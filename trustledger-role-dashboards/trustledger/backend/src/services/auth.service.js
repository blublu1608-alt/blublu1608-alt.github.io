const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { pool } = require('../config/db');

const SESSION_DAYS = Number(process.env.SESSION_TTL_DAYS || 7);
const COOKIE_NAME = process.env.SESSION_COOKIE_NAME || 'tl_session';
const isProduction = process.env.NODE_ENV === 'production';

function sha256(value) {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function cookieOptions(maxAge) {
  return {
    httpOnly: true,
    secure: isProduction,
    sameSite: 'lax',
    path: '/',
    ...(typeof maxAge === 'number' ? { maxAge } : {})
  };
}

function appendCookie(res, value, maxAge) {
  const parts = [
    `${COOKIE_NAME}=${encodeURIComponent(value)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${Math.floor(maxAge / 1000)}`
  ];
  if (isProduction) parts.push('Secure');
  res.append('Set-Cookie', parts.join('; '));
}

function clearCookie(res) {
  const parts = [`${COOKIE_NAME}=`, 'Path=/', 'HttpOnly', 'SameSite=Lax', 'Max-Age=0'];
  if (isProduction) parts.push('Secure');
  res.append('Set-Cookie', parts.join('; '));
}

function readCookie(req, name) {
  const header = req.headers.cookie || '';
  for (const part of header.split(';')) {
    const index = part.indexOf('=');
    if (index < 0) continue;
    if (part.slice(0, index).trim() === name) {
      try { return decodeURIComponent(part.slice(index + 1).trim()); }
      catch { return null; }
    }
  }
  return null;
}

async function createSession(userId, req, res) {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = sha256(rawToken);
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);

  await pool.query(
    `INSERT INTO user_sessions(user_id, session_token_hash, ip_address, user_agent, expires_at)
     VALUES ($1, $2, $3, $4, $5)`,
    [userId, tokenHash, req.ip, req.get('user-agent') || null, expiresAt]
  );

  appendCookie(res, rawToken, SESSION_DAYS * 24 * 60 * 60 * 1000);
}

async function authenticateRequest(req, res, next) {
  try {
    const rawToken = readCookie(req, COOKIE_NAME);
    if (!rawToken || !/^[a-f0-9]{64}$/i.test(rawToken)) {
      return res.status(401).json({ success: false, message: 'Authentication required.' });
    }

    const result = await pool.query(
      `SELECT u.id, u.full_name, u.email, u.role, u.avatar_url, u.is_active,
              s.id AS session_id, s.expires_at
       FROM user_sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.session_token_hash = $1
         AND s.revoked_at IS NULL
         AND s.expires_at > NOW()
       LIMIT 1`,
      [sha256(rawToken)]
    );

    const user = result.rows[0];
    if (!user || !user.is_active) {
      clearCookie(res);
      return res.status(401).json({ success: false, message: 'Session is invalid or expired.' });
    }

    req.user = {
      id: user.id,
      fullName: user.full_name,
      email: user.email,
      role: user.role,
      avatarUrl: user.avatar_url
    };
    req.sessionId = user.session_id;
    return next();
  } catch (error) {
    return next(error);
  }
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ success: false, message: 'Authentication required.' });
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ success: false, message: 'You do not have permission to access this resource.' });
    }
    return next();
  };
}

async function register({ fullName, email, password, role, shopName }) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const passwordHash = await bcrypt.hash(password, 12);
    const inserted = await client.query(
      `INSERT INTO users(full_name, email, password_hash, role)
       VALUES ($1, $2, $3, $4)
       RETURNING id, full_name, email, role, avatar_url`,
      [fullName.trim(), email.toLowerCase().trim(), passwordHash, role]
    );
    const user = inserted.rows[0];

    if (role === 'buyer') {
      await client.query('INSERT INTO buyer_profiles(user_id) VALUES ($1)', [user.id]);
    } else {
      await client.query(
        `INSERT INTO seller_profiles(user_id, shop_name)
         VALUES ($1, $2)`,
        [user.id, shopName.trim()]
      );
    }

    await client.query(
      `INSERT INTO audit_logs(actor_id, action, entity_type, entity_id, new_values)
       VALUES ($1, 'auth.register', 'user', $1, $2::jsonb)`,
      [user.id, JSON.stringify({ role })]
    );
    await client.query('COMMIT');
    return user;
  } catch (error) {
    await client.query('ROLLBACK');
    if (error.code === '23505') {
      const conflict = new Error('An account with this email already exists.');
      conflict.status = 409;
      throw conflict;
    }
    throw error;
  } finally {
    client.release();
  }
}

async function login({ email, password, req, res }) {
  const result = await pool.query(
    `SELECT id, full_name, email, password_hash, role, avatar_url, is_active
     FROM users WHERE email = $1 LIMIT 1`,
    [email.toLowerCase().trim()]
  );
  const user = result.rows[0];
  const valid = user ? await bcrypt.compare(password, user.password_hash) : false;
  if (!user || !valid || !user.is_active) {
    const error = new Error('Email or password is incorrect.');
    error.status = 401;
    throw error;
  }

  await createSession(user.id, req, res);
  await pool.query(
    `INSERT INTO audit_logs(actor_id, action, entity_type, entity_id)
     VALUES ($1, 'auth.login', 'user', $1)`, [user.id]
  );

  return { id: user.id, fullName: user.full_name, email: user.email, role: user.role, avatarUrl: user.avatar_url };
}

async function logout(req, res) {
  if (req.sessionId) {
    await pool.query('UPDATE user_sessions SET revoked_at = NOW() WHERE id = $1', [req.sessionId]);
    await pool.query(
      `INSERT INTO audit_logs(actor_id, action, entity_type, entity_id)
       VALUES ($1, 'auth.logout', 'user', $1)`, [req.user.id]
    );
  }
  clearCookie(res);
}

module.exports = {
  COOKIE_NAME,
  cookieOptions,
  createSession,
  authenticateRequest,
  requireRole,
  register,
  login,
  logout,
  sha256
};
