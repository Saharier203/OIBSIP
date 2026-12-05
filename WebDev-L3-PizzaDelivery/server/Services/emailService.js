import nodemailer from 'nodemailer';

const isDev = process.env.NODE_ENV !== 'production';
const RESEND_ENDPOINT = 'https://api.resend.com/emails';
const transportTimeouts = {
  connectionTimeout: 10000,
  greetingTimeout: 10000,
  socketTimeout: 15000,
};

// If SMTP credentials are provided via env, use them as a fallback.
let transporter;
if (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) {
  transporter = nodemailer.createTransport({
    ...transportTimeouts,
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT) || 587,
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });
} else {
  transporter = null;
}

function resendApiKey() {
  return process.env.RESEND_API_KEY?.trim() || '';
}

function fromAddress() {
  const name = process.env.FROM_NAME || 'Pizza Delivery';
  const email = process.env.FROM_EMAIL || 'no-reply@pizzadelivery.local';
  return `${name} <${email}>`;
}

async function getTransporter() {
  if (transporter) return transporter;
  if (isDev) {
    const testAccount = await nodemailer.createTestAccount();
    transporter = nodemailer.createTransport({
      ...transportTimeouts,
      host: testAccount.smtp.host,
      port: testAccount.smtp.port,
      auth: {
        user: testAccount.user,
        pass: testAccount.pass,
      },
    });
    console.log('Ethereal test account ready for:', testAccount.user);
    return transporter;
  }
  return null;
}

async function sendWithResend({ to, subject, html }) {
  const apiKey = resendApiKey();
  const fromEmail = process.env.FROM_EMAIL?.trim();

  if (!apiKey) {
    throw new Error('Resend API key is not configured');
  }
  if (!fromEmail) {
    throw new Error('FROM_EMAIL must be configured for Resend email');
  }

  const timeoutSignal =
    typeof AbortSignal.timeout === 'function' ? AbortSignal.timeout(10000) : undefined;

  let response;
  try {
    response = await fetch(RESEND_ENDPOINT, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromAddress(),
        to,
        subject,
        html,
      }),
      signal: timeoutSignal,
    });
  } catch {
    throw new Error('Resend email request failed');
  }

  if (!response.ok) {
    throw new Error(`Resend email failed with status ${response.status}`);
  }

  const data = await response.json().catch(() => ({}));
  console.log('Message sent via Resend: %s', data.id || '(no id)');
}

export async function sendEmail({ to, subject, html }) {
  if (resendApiKey()) {
    return sendWithResend({ to, subject, html });
  }

  const tr = await getTransporter();
  if (!tr) {
    throw new Error('Email transporter is not configured');
  }

  const info = await tr.sendMail({
    from: fromAddress(),
    to,
    subject,
    html,
  });

  console.log('Message sent: %s', info.messageId);
  if (isDev) {
    console.log('Preview URL: %s', nodemailer.getTestMessageUrl(info));
  }
}
