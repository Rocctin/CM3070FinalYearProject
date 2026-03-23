const nodemailer = require('nodemailer');

// Check which email provider is configured
const getEmailProvider = () => {
  if (process.env.RESEND_API_KEY) {
    return 'resend';
  }
  if (process.env.SMTP_HOST) {
    return 'smtp';
  }
  return null;
};

//Resend Configuration

const sendWithResend = async ({ email, username, verificationUrl }) => {
  // Dynamic import to avoid requiring resend if not used
  const { Resend } = require('resend');
  
  const resend = new Resend(process.env.RESEND_API_KEY);
  const fromEmail = process.env.EMAIL_FROM;

  const { data, error } = await resend.emails.send({
    from: fromEmail,
    to: email,
    subject: 'Verify your Guild Management account',
    html: `
      <div style="font-family: Arial, sans-serif; line-height: 1.6; color: #222;">
        <h2>Email verification required</h2>
        <p>Hello <strong>${username}</strong>,</p>
        <p>Please verify your email to activate your account.</p>
        <p>
          <a href="${verificationUrl}" style="display:inline-block;padding:10px 16px;background:#2563eb;color:#fff;text-decoration:none;border-radius:6px;">
            Verify Email
          </a>
        </p>
        <p>Or open this link:</p>
        <p><a href="${verificationUrl}">${verificationUrl}</a></p>
        <p>If you did not create this account, you can ignore this email.</p>
      </div>
    `,
    text: [
      `Hello ${username},`,
      '',
      'Please verify your email to activate your account:',
      verificationUrl,
      '',
      'If you did not create this account, you can ignore this email.'
    ].join('\n')
  });

  if (error) {
    throw new Error(error.message || 'Failed to send email via Resend');
  }

  return {
    delivered: true,
    messageId: data.id,
    method: 'resend'
  };
};

// SMTP Configuration (fallback)

const getSmtpConfig = () => {
  const host = process.env.SMTP_HOST;
  const port = parseInt(process.env.SMTP_PORT || '587', 10);
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  const from = process.env.SMTP_FROM || user;
  const secure = String(process.env.SMTP_SECURE || 'false').toLowerCase() === 'true';

  if (!host || !user || !pass || !from) {
    throw new Error('SMTP is not configured. Set SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, and SMTP_FROM.');
  }

  return {
    host,
    port,
    secure,
    auth: {
      user,
      pass
    },
    from
  };
};

const sendWithSmtp = async ({ email, username, verificationUrl }) => {
  const smtp = getSmtpConfig();
  const transporter = nodemailer.createTransport({
    host: smtp.host,
    port: smtp.port,
    secure: smtp.secure,
    auth: smtp.auth
  });

  const info = await transporter.sendMail({
    from: smtp.from,
    to: email,
    subject: 'Verify your Guild Management account',
    text: [
      `Hello ${username},`,
      '',
      'Please verify your email to activate your account:',
      verificationUrl,
      '',
      'If you did not create this account, you can ignore this email.'
    ].join('\n'),
    html: `
      <div style="font-family: Arial, sans-serif; line-height: 1.6; color: #222;">
        <h2>Email verification required</h2>
        <p>Hello <strong>${username}</strong>,</p>
        <p>Please verify your email to activate your account.</p>
        <p>
          <a href="${verificationUrl}" style="display:inline-block;padding:10px 16px;background:#2563eb;color:#fff;text-decoration:none;border-radius:6px;">
            Verify Email
          </a>
        </p>
        <p>Or open this link:</p>
        <p><a href="${verificationUrl}">${verificationUrl}</a></p>
        <p>If you did not create this account, you can ignore this email.</p>
      </div>
    `
  });

  return {
    delivered: true,
    messageId: info.messageId,
    method: 'smtp'
  };
};

//Main Export

const sendVerificationEmail = async ({ email, username, verificationUrl }) => {
  const provider = getEmailProvider();

  if (!provider) {
    throw new Error(
      'Email is not configured. Set RESEND_API_KEY for Resend, or SMTP_HOST/SMTP_USER/SMTP_PASS for SMTP.'
    );
  }

  if (provider === 'resend') {
    return sendWithResend({ email, username, verificationUrl });
  }

  return sendWithSmtp({ email, username, verificationUrl });
};

module.exports = {
  sendVerificationEmail,
  getEmailProvider
};
