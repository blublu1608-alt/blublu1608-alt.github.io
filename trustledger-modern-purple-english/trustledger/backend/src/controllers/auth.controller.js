const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { pool } = require('../config/db');
const auth = require('../services/auth.service');
const { sendPasswordResetEmail } = require('../services/mailer.service');

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function publicUser(user) {
  return {
    id: user.id,
    fullName: user.full_name || user.fullName,
    email: user.email,
    role: user.role,
    avatarUrl: user.avatar_url || user.avatarUrl || null
  };
}

async function register(req, res, next) {
  try {
    const { fullName, email, password, role, shopName } = req.body || {};
    if (typeof fullName !== 'string' || fullName.trim().length < 2 || fullName.trim().length > 150) {
      return res.status(400).json({ success: false, message: 'Full name must contain 2–150 characters.' });
    }
    if (typeof email !== 'string' || !emailPattern.test(email) || email.length > 255) {
      return res.status(400).json({ success: false, message: 'Please provide a valid email address.' });
    }
    if (typeof password !== 'string' || password.length < 10 || password.length > 72) {
      return res.status(400).json({ success: false, message: 'Password must contain 10–72 characters.' });
    }
    if (!['buyer', 'seller'].includes(role)) {
      return res.status(400).json({ success: false, message: 'Choose Buyer or Seller. Admin accounts cannot be self-registered.' });
    }
    if (role === 'seller' && (typeof shopName !== 'string' || shopName.trim().length < 2 || shopName.trim().length > 200)) {
      return res.status(400).json({ success: false, message: 'Seller shop name must contain 2–200 characters.' });
    }

    const user = await auth.register({ fullName, email, password, role, shopName });
    await auth.createSession(user.id, req, res);
    return res.status(201).json({ success: true, message: 'Account created successfully.', user: publicUser(user) });
  } catch (error) {
    if (error.status) return res.status(error.status).json({ success: false, message: error.message });
    return next(error);
  }
}

async function login(req, res, next) {
  try {
    const { email, password } = req.body || {};
    if (typeof email !== 'string' || typeof password !== 'string' || !email || !password) {
      return res.status(400).json({ success: false, message: 'Email and password are required.' });
    }
    const user = await auth.login({ email, password, req, res });
    return res.json({ success: true, message: 'Login successful.', user });
  } catch (error) {
    if (error.status) return res.status(error.status).json({ success: false, message: error.message });
    return next(error);
  }
}

async function logout(req, res, next) {
  try {
    await auth.logout(req, res);
    return res.json({ success: true, message: 'Logged out successfully.' });
  } catch (error) { return next(error); }
}

async function me(req, res) {
  return res.json({ success: true, user: req.user });
}

async function forgotPassword(req, res, next) {
  try {
    const email = typeof req.body?.email === 'string' ? req.body.email.toLowerCase().trim() : '';
    // Always return the same message to avoid disclosing which emails have accounts.
    const genericMessage = 'If an account exists for this email, password-reset instructions will be sent.';
    if (!emailPattern.test(email)) return res.json({ success: true, message: genericMessage });

    const result = await pool.query('SELECT id, email FROM users WHERE email = $1 AND is_active = TRUE LIMIT 1', [email]);
    const user = result.rows[0];
    if (user) {
      const rawToken = crypto.randomBytes(32).toString('hex');
      const tokenHash = auth.sha256(rawToken);
      await pool.query(
        `INSERT INTO password_reset_tokens(user_id, token_hash, expires_at)
         VALUES ($1, $2, NOW() + INTERVAL '30 minutes')`, [user.id, tokenHash]
      );
      const baseUrl = (process.env.APP_BASE_URL || `${req.protocol}://${req.get('host')}`).replace(/\/$/, '');
      const resetUrl = `${baseUrl}/reset-password.html?token=${rawToken}`;
      try {
        await sendPasswordResetEmail(user.email, resetUrl);
      } catch (mailError) {
        console.error('Password reset delivery failed:', mailError.message);
        if (process.env.NODE_ENV === 'production') return res.status(503).json({ success: false, message: 'Password reset delivery is temporarily unavailable.' });
      }
    }
    return res.json({ success: true, message: genericMessage });
  } catch (error) { return next(error); }
}

async function resetPassword(req, res, next) {
  const client = await pool.connect();
  try {
    const { token, newPassword } = req.body || {};
    if (typeof token !== 'string' || !/^[a-f0-9]{64}$/i.test(token)) {
      return res.status(400).json({ success: false, message: 'Reset link is invalid or expired.' });
    }
    if (typeof newPassword !== 'string' || newPassword.length < 10 || newPassword.length > 72) {
      return res.status(400).json({ success: false, message: 'Password must contain 10–72 characters.' });
    }

    await client.query('BEGIN');
    const tokenResult = await client.query(
      `SELECT id, user_id FROM password_reset_tokens
       WHERE token_hash = $1 AND used_at IS NULL AND expires_at > NOW()
       FOR UPDATE`, [auth.sha256(token)]
    );
    const reset = tokenResult.rows[0];
    if (!reset) {
      await client.query('ROLLBACK');
      return res.status(400).json({ success: false, message: 'Reset link is invalid or expired.' });
    }

    const passwordHash = await bcrypt.hash(newPassword, 12);
    await client.query('UPDATE users SET password_hash = $1, updated_at = NOW() WHERE id = $2', [passwordHash, reset.user_id]);
    await client.query('UPDATE password_reset_tokens SET used_at = NOW() WHERE id = $1', [reset.id]);
    await client.query('UPDATE user_sessions SET revoked_at = NOW() WHERE user_id = $1 AND revoked_at IS NULL', [reset.user_id]);
    await client.query(
      `INSERT INTO audit_logs(actor_id, action, entity_type, entity_id)
       VALUES ($1, 'auth.password_reset', 'user', $1)`, [reset.user_id]
    );
    await client.query('COMMIT');
    return res.json({ success: true, message: 'Password reset successfully. Please sign in again.' });
  } catch (error) {
    await client.query('ROLLBACK');
    return next(error);
  } finally { client.release(); }
}

module.exports = { register, login, logout, me, forgotPassword, resetPassword };
