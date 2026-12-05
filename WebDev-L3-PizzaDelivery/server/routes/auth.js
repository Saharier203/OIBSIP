import express from 'express';
import User from '../Models/User.js';
import jwt from 'jsonwebtoken';
import { requireAuth } from '../middleware/auth.js';
import { sendEmail } from '../Services/emailService.js';
import { hashToken } from '../utils/token.js';

const router = express.Router();

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const RESEND_COOLDOWN_MS = 60 * 1000;
const resendCooldowns = new Map();

function normalizeEmail(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

function clientBaseUrl() {
  return (process.env.CLIENT_URL || 'http://localhost:5173')
    .split(',')[0]
    .trim();
}

function isDuplicateKeyError(err) {
  return err?.code === 11000;
}

function isDatabaseUnavailableError(err) {
  if (
    [
      'MongooseServerSelectionError',
      'MongoNetworkError',
      'MongoTimeoutError',
      'MongoNotConnectedError',
      'MongoTopologyClosedError',
    ].includes(err?.name)
  ) {
    return true;
  }
  return err?.name === 'MongooseError' && /buffering timed out/i.test(err?.message || '');
}

function sendValidationError(res, fields, message = 'Please fix the highlighted fields.') {
  return res.status(400).json({ error: message, code: 'VALIDATION_ERROR', fields });
}

function mapValidationErrors(err) {
  const fields = {};
  for (const key of ['name', 'email', 'password']) {
    const message = err?.errors?.[key]?.message;
    if (message) fields[key] = message;
  }
  return fields;
}

function cooldownRemainingMs(email) {
  const last = resendCooldowns.get(email);
  if (!last) return 0;
  return Math.max(0, RESEND_COOLDOWN_MS - (Date.now() - last));
}

function markResend(email) {
  resendCooldowns.set(email, Date.now());
  const timer = setTimeout(() => resendCooldowns.delete(email), RESEND_COOLDOWN_MS);
  if (typeof timer.unref === 'function') timer.unref();
}

async function sendVerificationEmail(user, token) {
  const clientUrl = clientBaseUrl();
  const verifyUrl = `${clientUrl}/verify-email?token=${encodeURIComponent(token)}`;

  try {
    await sendEmail({
      to: user.email,
      subject: 'Verify your Pizza Delivery account',
      html: `<p>Hi ${user.name},</p><p>Thanks for signing up. Please verify your email:</p><p><a href="${verifyUrl}">Verify my email</a></p><p>This link expires in 24 hours.</p>`,
    });
    return true;
  } catch (mailErr) {
    console.error('Verification email failed:', mailErr.message);
    return false;
  }
}

function handleUnexpectedAuthError(res, err, context) {
  if (isDatabaseUnavailableError(err)) {
    console.error(`${context} database error:`, err.name);
    return res.status(503).json({
      error: 'This service is temporarily unavailable. Please try again in a moment.',
      code: 'SERVICE_UNAVAILABLE',
    });
  }

  console.error(`${context} error:`, err);
  return res.status(500).json({
    error: 'Something went wrong on our side. Please try again.',
    code: 'SERVER_ERROR',
  });
}

function issueAuthCookie(res, user) {
  const token = jwt.sign(
    { id: user._id, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
  );

  res.cookie('token', token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}

function publicUser(user) {
  return { id: user._id, name: user.name, email: user.email, role: user.role };
}

// --- POST /api/auth/register ---
router.post('/register', async (req, res) => {
  try {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const email = normalizeEmail(req.body?.email);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    const fields = {};
    if (!name) fields.name = 'Full name is required.';
    else if (name.length > 50) fields.name = 'Full name must be 50 characters or fewer.';
    if (!email) fields.email = 'Email is required.';
    else if (!EMAIL_PATTERN.test(email)) fields.email = 'Enter a valid email address.';
    if (!password) fields.password = 'Password is required.';
    else if (password.length < 6) fields.password = 'Password must be at least 6 characters.';
    else if (password.length > 128) fields.password = 'Password must be 128 characters or fewer.';

    if (Object.keys(fields).length > 0) {
      return sendValidationError(res, fields);
    }

    const existingUser = await User.findOne({ email });
    if (existingUser) {
      if (existingUser.isEmailVerified) {
        return res.status(409).json({
          error: 'An account with this email already exists. Please log in instead.',
          code: 'EMAIL_EXISTS',
          fields: { email: 'This email is already registered.' },
        });
      }

      if (cooldownRemainingMs(email) > 0) {
        return res.status(200).json({
          message: 'A verification email was sent to this address recently. Please check your inbox, or try again in a minute.',
          code: 'VERIFICATION_COOLDOWN',
          emailSent: false,
        });
      }

      markResend(email);
      const verificationToken = existingUser.generateEmailVerificationToken();
      await existingUser.save();
      const emailSent = await sendVerificationEmail(existingUser, verificationToken);

      return res.status(200).json({
        message: emailSent
          ? 'This email is already registered but not verified. We sent a new verification email.'
          : 'This email is already registered but not verified. We could not send the verification email right now.',
        code: emailSent ? 'VERIFICATION_RESENT' : 'VERIFICATION_EMAIL_FAILED',
        emailSent,
      });
    }

    const user = new User({ name, email, password });
    const verificationToken = user.generateEmailVerificationToken();
    await user.save();

    const emailSent = await sendVerificationEmail(user, verificationToken);

    return res.status(201).json({
      message: emailSent
        ? 'Account created! Please check your email to verify your account.'
        : 'Account created, but we could not send the verification email. You can resend it from this page.',
      code: emailSent ? 'REGISTERED' : 'REGISTERED_EMAIL_FAILED',
      emailSent,
      user: { id: user._id, name: user.name, email: user.email },
    });
  } catch (err) {
    if (isDuplicateKeyError(err)) {
      return res.status(409).json({
        error: 'An account with this email already exists. Please log in instead.',
        code: 'EMAIL_EXISTS',
        fields: { email: 'This email is already registered.' },
      });
    }
    if (err?.name === 'ValidationError') {
      const fields = mapValidationErrors(err);
      return sendValidationError(res, fields, 'Please check your details and try again.');
    }
    return handleUnexpectedAuthError(res, err, 'Registration');
  }
});

// --- POST /api/auth/resend-verification ---
router.post('/resend-verification', async (req, res) => {
  try {
    const email = normalizeEmail(req.body?.email);
    const fields = {};
    if (!email) fields.email = 'Email is required.';
    else if (!EMAIL_PATTERN.test(email)) fields.email = 'Enter a valid email address.';
    if (Object.keys(fields).length > 0) {
      return sendValidationError(res, fields);
    }

    const genericMessage =
      'If an unverified account exists for this email, a new verification email has been sent.';
    const user = await User.findOne({ email });
    if (!user || user.isEmailVerified) {
      return res.json({ message: genericMessage, code: 'VERIFICATION_REQUESTED' });
    }

    if (cooldownRemainingMs(email) > 0) {
      return res.status(429).json({
        error: 'A verification email was sent recently. Please wait a minute before trying again.',
        code: 'RESEND_COOLDOWN',
      });
    }

    markResend(email);
    const verificationToken = user.generateEmailVerificationToken();
    await user.save();
    const emailSent = await sendVerificationEmail(user, verificationToken);

    if (!emailSent) {
      return res.status(502).json({
        error: 'We could not send the verification email right now. Please try again later.',
        code: 'EMAIL_SEND_FAILED',
      });
    }

    return res.json({
      message: 'A new verification email has been sent. Please check your inbox.',
      code: 'VERIFICATION_SENT',
    });
  } catch (err) {
    return handleUnexpectedAuthError(res, err, 'Resend verification');
  }
});

// --- GET /api/auth/verify-email/:token ---
router.get('/verify-email/:token', async (req, res) => {
  try {
    const hashed = hashToken(req.params.token);
    const user = await User.findOne({
      emailVerificationToken: hashed,
      emailVerificationExpires: { $gt: Date.now() },
    });

    if (!user) {
      return res.status(400).json({ error: 'Invalid or expired verification token' });
    }

    user.isEmailVerified = true;
    user.emailVerificationToken = undefined;
    user.emailVerificationExpires = undefined;
    await user.save();

    res.json({ message: 'Email verified successfully.' });
  } catch (err) {
    console.error('Verify email error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// --- POST /api/auth/login ---
router.post('/login', async (req, res) => {
  try {
    const email = normalizeEmail(req.body?.email);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const user = await User.findOne({ email }).select('+password');
    if (!user) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    issueAuthCookie(res, user);

    // Do NOT send the password or token in the response body
    res.json({ message: 'Login successful', user: publicUser(user) });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// --- POST /api/auth/admin/login ---
router.post('/admin/login', async (req, res) => {
  try {
    const email = normalizeEmail(req.body?.email);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }

    const user = await User.findOne({ email }).select('+password');
    if (!user || !(await user.comparePassword(password))) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    if (user.role !== 'admin') {
      return res.status(403).json({ error: 'Admin access required' });
    }

    issueAuthCookie(res, user);

    res.json({ message: 'Admin login successful', user: publicUser(user) });
  } catch (err) {
    console.error('Admin login error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// --- POST /api/auth/forgot-password ---
router.post('/forgot-password', async (req, res) => {
  try {
    const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    if (!email) {
      return res.status(400).json({ error: 'Email is required' });
    }

    const genericMessage = 'If that email is registered, a reset link has been sent.';
    const user = await User.findOne({ email });
    if (!user) {
      return res.json({ message: genericMessage });
    }

    const resetToken = user.generatePasswordResetToken();
    await user.save();

    const clientUrl = clientBaseUrl();
    const resetUrl = `${clientUrl}/reset-password?token=${resetToken}`;

    if (process.env.NODE_ENV !== 'production') {
      console.log('DEV reset URL:', resetUrl);
    }

    sendEmail({
      to: user.email,
      subject: 'Reset your Pizza Delivery password',
      html: `<p>Hi ${user.name},</p><p>Reset your password using the link below:</p><p><a href="${resetUrl}">Reset password</a></p><p>This link expires in 1 hour. If you did not request this, you can ignore this email.</p>`,
    }).catch((mailErr) => console.error('Reset email failed:', mailErr.message));

    res.json({ message: genericMessage });
  } catch (err) {
    console.error('Forgot password error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// --- POST /api/auth/reset-password/:token ---
router.post('/reset-password/:token', async (req, res) => {
  try {
    const password = req.body.password;
    if (!password || password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters' });
    }

    const hashed = hashToken(req.params.token);
    const user = await User.findOne({
      passwordResetToken: hashed,
      passwordResetExpires: { $gt: Date.now() },
    });

    if (!user) {
      return res.status(400).json({ error: 'Invalid or expired reset token' });
    }

    user.password = password;
    user.passwordResetToken = undefined;
    user.passwordResetExpires = undefined;
    await user.save();

    res.json({ message: 'Password reset successful. You can now log in.' });
  } catch (err) {
    console.error('Reset password error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// --- GET /api/auth/me (protected) ---
router.get('/me', requireAuth, (req, res) => {
  res.json(req.user);
});

// --- POST /api/auth/logout ---
router.post('/logout', (req, res) => {
  res.clearCookie('token');
  res.json({ message: 'Logged out successfully' });
});

export default router;