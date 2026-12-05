import test from 'node:test';
import assert from 'node:assert/strict';

const ENV_KEYS = [
  'NODE_ENV',
  'RESEND_API_KEY',
  'FROM_EMAIL',
  'FROM_NAME',
  'SMTP_HOST',
  'SMTP_USER',
  'SMTP_PASS',
];
const originalEnv = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]));
const originalFetch = globalThis.fetch;
let caseId = 0;

test.afterEach(() => {
  for (const key of ENV_KEYS) {
    if (originalEnv[key] === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = originalEnv[key];
    }
  }
  globalThis.fetch = originalFetch;
});

async function loadEmailService() {
  caseId += 1;
  return import(`../Services/emailService.js?case=${caseId}`);
}

function clearSmtpEnv() {
  delete process.env.SMTP_HOST;
  delete process.env.SMTP_USER;
  delete process.env.SMTP_PASS;
}

test('sends email through Resend when RESEND_API_KEY is configured', async () => {
  process.env.NODE_ENV = 'production';
  process.env.RESEND_API_KEY = 'test-key';
  process.env.FROM_EMAIL = 'sender@example.com';
  process.env.FROM_NAME = 'Test Pizza';
  clearSmtpEnv();

  let captured;
  globalThis.fetch = async (url, options) => {
    captured = { url, options };
    return {
      ok: true,
      json: async () => ({ id: 'email_123' }),
    };
  };

  const { sendEmail } = await loadEmailService();
  await sendEmail({
    to: 'customer@example.com',
    subject: 'Hello',
    html: '<p>Hi</p>',
  });

  assert.equal(captured.url, 'https://api.resend.com/emails');
  assert.equal(captured.options.method, 'POST');
  assert.equal(captured.options.headers.Authorization, 'Bearer test-key');
  assert.equal(captured.options.headers['Content-Type'], 'application/json');

  const body = JSON.parse(captured.options.body);
  assert.equal(body.from, 'Test Pizza <sender@example.com>');
  assert.equal(body.to, 'customer@example.com');
  assert.equal(body.subject, 'Hello');
  assert.equal(body.html, '<p>Hi</p>');
});

test('reports Resend HTTP failures without leaking the API key', async () => {
  process.env.NODE_ENV = 'production';
  process.env.RESEND_API_KEY = 'test-key';
  process.env.FROM_EMAIL = 'sender@example.com';
  clearSmtpEnv();

  globalThis.fetch = async () => ({
    ok: false,
    status: 422,
    text: async () => 'invalid sender',
  });

  const { sendEmail } = await loadEmailService();

  await assert.rejects(
    () =>
      sendEmail({
        to: 'customer@example.com',
        subject: 'Hello',
        html: '<p>Hi</p>',
      }),
    (err) => {
      assert.match(err.message, /Resend email failed with status 422/);
      assert.doesNotMatch(err.message, /test-key/);
      return true;
    }
  );
});

test('reports Resend network failures safely', async () => {
  process.env.NODE_ENV = 'production';
  process.env.RESEND_API_KEY = 'test-key';
  process.env.FROM_EMAIL = 'sender@example.com';
  clearSmtpEnv();

  globalThis.fetch = async () => {
    throw new Error('network down');
  };

  const { sendEmail } = await loadEmailService();

  await assert.rejects(
    () =>
      sendEmail({
        to: 'customer@example.com',
        subject: 'Hello',
        html: '<p>Hi</p>',
      }),
    (err) => {
      assert.equal(err.message, 'Resend email request failed');
      assert.doesNotMatch(err.message, /test-key/);
      return true;
    }
  );
});

test('fails safely in production when no email provider is configured', async () => {
  process.env.NODE_ENV = 'production';
  delete process.env.RESEND_API_KEY;
  delete process.env.FROM_EMAIL;
  clearSmtpEnv();

  const { sendEmail } = await loadEmailService();

  await assert.rejects(
    () =>
      sendEmail({
        to: 'customer@example.com',
        subject: 'Hello',
        html: '<p>Hi</p>',
      }),
    /Email transporter is not configured/
  );
});
