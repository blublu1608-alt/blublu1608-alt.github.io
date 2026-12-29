const nodemailer = require('nodemailer');

function hasSmtpConfig() {
  return Boolean(process.env.SMTP_HOST && process.env.SMTP_FROM);
}

async function sendPasswordResetEmail(to, resetUrl) {
  if (!hasSmtpConfig()) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('SMTP is not configured for password-reset delivery.');
    }
    console.log(`[DEV ONLY] Password reset link for ${to}: ${resetUrl}`);
    return;
  }

  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: process.env.SMTP_SECURE === 'true',
    auth: process.env.SMTP_USER ? {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASSWORD
    } : undefined
  });

  await transporter.sendMail({
    from: process.env.SMTP_FROM,
    to,
    subject: 'Reset your TrustLedger password',
    text: `Use this link to reset your TrustLedger password. The link expires in 30 minutes: ${resetUrl}`,
    html: `<p>You requested a TrustLedger password reset.</p><p><a href="${resetUrl}">Reset password</a></p><p>This link expires in 30 minutes. If you did not request this, ignore this email.</p>`
  });
}

module.exports = { sendPasswordResetEmail };
