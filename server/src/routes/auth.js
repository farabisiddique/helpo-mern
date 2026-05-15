const express = require('express');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { OAuth2Client } = require('google-auth-library');
const User = require('../models/User');
const requireAuth = require('../middleware/requireAuth');
const { sendVerificationEmail, sendPasswordResetEmail } = require('../lib/mailer');

const router = express.Router();

// Lazily build the Google client so missing env vars only break the /google
// route, not the whole auth router.
let googleClient = null;
function getGoogleClient() {
  if (googleClient) return googleClient;
  if (!process.env.GOOGLE_CLIENT_ID) return null;
  googleClient = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);
  return googleClient;
}

const VERIFY_TOKEN_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const RESET_TOKEN_TTL_MS  = 60 * 60 * 1000;      // 1 hour

function signToken(userId) {
  return jwt.sign({ sub: userId.toString() }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  });
}

function makeToken() {
  const raw = crypto.randomBytes(32).toString('hex');
  const hash = crypto.createHash('sha256').update(raw).digest('hex');
  return { raw, hash };
}

function hashToken(raw) {
  return crypto.createHash('sha256').update(String(raw)).digest('hex');
}

// ============================================================
// Register — creates an unverified user and emails a verify link.
// We DO NOT return a JWT here: login is hard-blocked until verified.
// ============================================================
router.post('/register', async (req, res, next) => {
  try {
    const { email, password, name } = req.body || {};

    if (!email || !password || !name) {
      return res.status(400).json({ error: 'email, password, and name are required' });
    }
    if (password.length < 8) {
      return res.status(400).json({ error: 'Password must be at least 8 characters' });
    }

    const normalizedEmail = email.toLowerCase().trim();
    const existing = await User.findOne({ email: normalizedEmail });
    if (existing) {
      return res.status(409).json({ error: 'An account with that email already exists' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const { raw, hash } = makeToken();

    const user = await User.create({
      email: normalizedEmail,
      name,
      passwordHash,
      emailVerified: false,
      emailVerifyTokenHash: hash,
      emailVerifyExpires: new Date(Date.now() + VERIFY_TOKEN_TTL_MS),
    });

    // Fire-and-await the email but don't block the response on a failure —
    // the user can use /resend-verification if it doesn't arrive.
    try {
      await sendVerificationEmail(user, raw);
    } catch (err) {
      console.error('[auth/register] failed to send verification email:', err.message);
    }

    return res.status(201).json({
      message: 'Account created. Check your email for a verification link.',
      email: user.email,
    });
  } catch (err) {
    next(err);
  }
});

// ============================================================
// Login — hard block: unverified emails cannot sign in.
// ============================================================
router.post('/login', async (req, res, next) => {
  try {
    const { email, password } = req.body || {};
    if (!email || !password) {
      return res.status(400).json({ error: 'email and password are required' });
    }

    const user = await User.findOne({ email: email.toLowerCase().trim() }).select('+passwordHash');
    if (!user) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    if (!user.passwordHash) {
      return res.status(401).json({
        error: 'This account was created with Google sign-in. Use "Continue with Google" instead.',
        code: 'oauth_only_account',
      });
    }

    if (!(await user.comparePassword(password))) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    if (!user.emailVerified) {
      return res.status(403).json({
        error: 'Please verify your email before logging in.',
        code: 'email_not_verified',
        email: user.email,
      });
    }

    const token = signToken(user._id);
    return res.json({ token, user: user.toPublicJSON() });
  } catch (err) {
    next(err);
  }
});

router.get('/me', requireAuth, async (req, res, next) => {
  try {
    const user = await User.findById(req.userId);
    if (!user) return res.status(401).json({ error: 'User no longer exists' });
    return res.json({ user: user.toPublicJSON() });
  } catch (err) {
    next(err);
  }
});

// ============================================================
// Email verification
// ============================================================

// POST /api/auth/verify-email  { token }
router.post('/verify-email', async (req, res, next) => {
  try {
    const { token } = req.body || {};
    if (!token) return res.status(400).json({ error: 'token is required' });

    const user = await User.findOne({
      emailVerifyTokenHash: hashToken(token),
      emailVerifyExpires: { $gt: new Date() },
    }).select('+emailVerifyTokenHash +emailVerifyExpires');

    if (!user) {
      return res.status(400).json({ error: 'This verification link is invalid or has expired.' });
    }

    user.emailVerified = true;
    user.emailVerifyTokenHash = null;
    user.emailVerifyExpires = null;
    await user.save();

    // Issue a JWT so the client can transition straight to a logged-in state.
    const jwtToken = signToken(user._id);
    return res.json({ token: jwtToken, user: user.toPublicJSON() });
  } catch (err) {
    next(err);
  }
});

// POST /api/auth/resend-verification  { email }
// Always returns 200 to avoid revealing whether an account exists.
router.post('/resend-verification', async (req, res, next) => {
  try {
    const { email } = req.body || {};
    if (!email) return res.status(400).json({ error: 'email is required' });

    const user = await User.findOne({ email: email.toLowerCase().trim() })
      .select('+emailVerifyTokenHash +emailVerifyExpires');

    if (user && !user.emailVerified) {
      const { raw, hash } = makeToken();
      user.emailVerifyTokenHash = hash;
      user.emailVerifyExpires = new Date(Date.now() + VERIFY_TOKEN_TTL_MS);
      await user.save();
      try {
        await sendVerificationEmail(user, raw);
      } catch (err) {
        console.error('[auth/resend-verification] send failed:', err.message);
      }
    }

    return res.json({
      message: "If that email belongs to an unverified account, we've sent a fresh verification link.",
    });
  } catch (err) {
    next(err);
  }
});

// ============================================================
// Password reset
// ============================================================

// POST /api/auth/forgot-password  { email }
// Always returns 200 so the endpoint can't be used as an account-existence oracle.
router.post('/forgot-password', async (req, res, next) => {
  try {
    const { email } = req.body || {};
    if (!email) return res.status(400).json({ error: 'email is required' });

    const user = await User.findOne({ email: email.toLowerCase().trim() })
      .select('+passwordResetTokenHash +passwordResetExpires');

    if (user) {
      const { raw, hash } = makeToken();
      user.passwordResetTokenHash = hash;
      user.passwordResetExpires = new Date(Date.now() + RESET_TOKEN_TTL_MS);
      await user.save();
      try {
        await sendPasswordResetEmail(user, raw);
      } catch (err) {
        console.error('[auth/forgot-password] send failed:', err.message);
      }
    }

    return res.json({
      message: "If that email is registered, we've sent reset instructions.",
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/auth/reset-password  { token, password }
router.post('/reset-password', async (req, res, next) => {
  try {
    const { token, password } = req.body || {};
    if (!token || !password) {
      return res.status(400).json({ error: 'token and password are required' });
    }
    if (password.length < 8) {
      return res.status(400).json({ error: 'Password must be at least 8 characters' });
    }

    const user = await User.findOne({
      passwordResetTokenHash: hashToken(token),
      passwordResetExpires: { $gt: new Date() },
    }).select('+passwordResetTokenHash +passwordResetExpires +passwordHash');

    if (!user) {
      return res.status(400).json({ error: 'This reset link is invalid or has expired.' });
    }

    user.passwordHash = await bcrypt.hash(password, 10);
    user.passwordResetTokenHash = null;
    user.passwordResetExpires = null;
    // If somehow the email was never verified, completing a reset (which proves
    // mailbox control) is a good moment to flip the flag.
    if (!user.emailVerified) user.emailVerified = true;
    await user.save();

    const jwtToken = signToken(user._id);
    return res.json({ token: jwtToken, user: user.toPublicJSON() });
  } catch (err) {
    next(err);
  }
});

// ============================================================
// Google sign-in
//
// Client sends Google's ID token (JWT) in the request body. We verify it
// against Google's public keys, then find-or-create the matching user.
// Auto-link policy: if an account with that email already exists, we attach
// the Google sub to it instead of creating a duplicate. Safe because Google
// only issues ID tokens for verified email addresses.
// ============================================================
router.post('/google', async (req, res, next) => {
  try {
    const { credential } = req.body || {};
    if (!credential) return res.status(400).json({ error: 'credential is required' });

    const client = getGoogleClient();
    if (!client) {
      return res.status(503).json({ error: 'Google sign-in is not configured on this server.' });
    }

    let payload;
    try {
      const ticket = await client.verifyIdToken({
        idToken: credential,
        audience: process.env.GOOGLE_CLIENT_ID,
      });
      payload = ticket.getPayload();
    } catch {
      return res.status(401).json({ error: 'Google sign-in failed. Please try again.' });
    }

    const googleId = payload.sub;
    const email = (payload.email || '').toLowerCase();
    const name = payload.name || email;
    const picture = payload.picture || '';

    if (!email || !payload.email_verified) {
      return res.status(400).json({ error: 'Your Google account email is not verified.' });
    }

    // 1. Already linked? Just log in.
    let user = await User.findOne({ googleId });

    // 2. Existing email-only account → auto-link.
    if (!user) {
      user = await User.findOne({ email });
      if (user) {
        user.googleId = googleId;
        if (!user.emailVerified) user.emailVerified = true;
        if (!user.avatarUrl && picture) user.avatarUrl = picture;
        await user.save();
      }
    }

    // 3. Brand-new user.
    if (!user) {
      user = await User.create({
        email,
        name,
        googleId,
        emailVerified: true,
        avatarUrl: picture,
      });
    }

    const token = signToken(user._id);
    return res.json({ token, user: user.toPublicJSON() });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
