const nodemailer = require('nodemailer');

const isSmtpConfigured = () => {
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  return Boolean(
    user &&
      pass &&
      !user.includes('your_email') &&
      !pass.includes('your_app_password')
  );
};

const createTransporter = () => {
  const host = process.env.SMTP_HOST || 'smtp.gmail.com';
  const port = Number(process.env.SMTP_PORT) || 587;

  return nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });
};

/**
 * Send an email via Nodemailer SMTP.
 * Gracefully skips if SMTP credentials are not yet configured in .env.
 */
const sendEmail = async ({ to, subject, html, text }) => {
  if (!isSmtpConfigured()) {
    console.warn(
      `[Email Skipped] SMTP_USER / SMTP_PASS not configured in .env. Would send "${subject}" to ${to}`
    );
    return { sent: false, reason: 'SMTP not configured' };
  }

  const transporter = createTransporter();
  const from =
    process.env.SMTP_FROM || `"SocialFlow" <${process.env.SMTP_USER}>`;

  const info = await transporter.sendMail({
    from,
    to,
    subject,
    text,
    html,
  });

  return { sent: true, messageId: info.messageId };
};

const buildInviteEmailHtml = ({
  name,
  email,
  password,
  roleLabel,
  agencyName,
  loginUrl,
}) => `
  <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 560px; margin: 0 auto; padding: 32px 24px; background: #f6f8fb;">
    <div style="background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 32px;">
      <div style="margin-bottom: 20px;">
        <span style="display: inline-block; background: #1d4ed8; color: #ffffff; font-weight: 700; font-size: 14px; padding: 6px 12px; border-radius: 8px;">SocialFlow</span>
      </div>
      <h2 style="margin: 0 0 12px; color: #0f172a; font-size: 20px;">You're invited to ${agencyName || 'SocialFlow'}</h2>
      <p style="margin: 0 0 16px; color: #475569; font-size: 14px; line-height: 1.6;">
        Hi <strong>${name}</strong>, you have been invited as a <strong>${roleLabel}</strong> on SocialFlow.
      </p>
      <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 16px; margin-bottom: 24px; font-size: 13px; color: #334155;">
        <div style="margin-bottom: 6px;"><strong>Email:</strong> ${email}</div>
        <div><strong>Temporary Password:</strong> <code style="background: #e2e8f0; padding: 2px 6px; border-radius: 4px;">${password}</code></div>
      </div>
      <a href="${loginUrl}" style="display: inline-block; background: #1d4ed8; color: #ffffff; text-decoration: none; font-weight: 600; font-size: 14px; padding: 10px 20px; border-radius: 8px;">
        Sign In to SocialFlow
      </a>
      <p style="margin: 24px 0 0; color: #94a3b8; font-size: 12px;">
        Please change your password from Settings after logging in.
      </p>
    </div>
  </div>
`;

const buildResetPasswordHtml = ({ name, resetUrl }) => `
  <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 560px; margin: 0 auto; padding: 32px 24px; background: #f6f8fb;">
    <div style="background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 32px;">
      <div style="margin-bottom: 20px;">
        <span style="display: inline-block; background: #1d4ed8; color: #ffffff; font-weight: 700; font-size: 14px; padding: 6px 12px; border-radius: 8px;">SocialFlow</span>
      </div>
      <h2 style="margin: 0 0 12px; color: #0f172a; font-size: 20px;">Reset your password</h2>
      <p style="margin: 0 0 20px; color: #475569; font-size: 14px; line-height: 1.6;">
        Hi <strong>${name}</strong>, click the button below to reset your SocialFlow password. This link expires in 10 minutes.
      </p>
      <a href="${resetUrl}" style="display: inline-block; background: #1d4ed8; color: #ffffff; text-decoration: none; font-weight: 600; font-size: 14px; padding: 10px 20px; border-radius: 8px;">
        Reset Password
      </a>
      <p style="margin: 24px 0 0; color: #94a3b8; font-size: 12px;">
        If you didn't request this, you can safely ignore this email.
      </p>
    </div>
  </div>
`;

module.exports = {
  sendEmail,
  buildInviteEmailHtml,
  buildResetPasswordHtml,
};
