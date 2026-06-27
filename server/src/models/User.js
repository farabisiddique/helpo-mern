const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const socialsSchema = new mongoose.Schema(
  {
    facebook:  { type: String, default: '' },
    instagram: { type: String, default: '' },
    linkedin:  { type: String, default: '' },
    twitter:   { type: String, default: '' },
  },
  { _id: false }
);

const userSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    // Optional: a Google-signed-up user has no password until they set one
    // via the forgot-password flow. The login route guards against this.
    passwordHash: {
      type: String,
      default: null,
      select: false,
    },
    // Google's stable user id ("sub" claim). Sparse so users without one
    // don't all collide on `null`; unique so two users can't claim the same.
    // NOTE: do NOT add `default: null` — that would write the field on every
    // doc and the sparse index would then treat them all as duplicate nulls.
    googleId: {
      type: String,
      unique: true,
      sparse: true,
    },
    name: { type: String, required: true, trim: true },
    designation: { type: String, default: '', trim: true, maxlength: 120 },
    avatarUrl: { type: String, default: '' },
    coverUrl: { type: String, default: '' },
    bio: { type: String, default: '', maxlength: 2000 },
    location: { type: String, default: '', trim: true, maxlength: 120 },
    skills: { type: [String], default: [] },
    // Admin-managed category slugs (multi-select). Distinct from `skills`,
    // which remains free-text for specific tools/abilities.
    categories: { type: [String], default: [], index: true },
    portfolio: { type: [String], default: [] },
    socials: { type: socialsSchema, default: () => ({}) },

    // Preferred DISPLAY currency. The platform's base/ledger currency is always
    // USD; this only changes how amounts are shown to this user. Defaulted from
    // the user's location on the client, overridable in profile settings.
    currency: { type: String, enum: ['USD', 'EUR', 'BDT'], default: 'USD' },

    // Stripe Connect (for helper payouts). stripeAccountId is the Express
    // account ID (acct_…); stripeOnboarded flips to true once the helper
    // completes Stripe's onboarding flow and the account is transfer-capable.
    stripeAccountId: { type: String, default: null },
    stripeOnboarded: { type: Boolean, default: false },

    // Email verification + password reset.
    // Tokens are stored hashed (SHA-256 hex). The raw token is what we put in
    // the email link; on incoming requests we hash it and compare. This way a
    // leaked DB doesn't immediately yield usable tokens.
    emailVerified: { type: Boolean, default: false, index: true },
    emailVerifyTokenHash: { type: String, default: null, select: false },
    emailVerifyExpires: { type: Date, default: null, select: false },
    passwordResetTokenHash: { type: String, default: null, select: false },
    passwordResetExpires: { type: Date, default: null, select: false },
  },
  { timestamps: true }
);

userSchema.methods.comparePassword = function (plain) {
  if (!this.passwordHash) return Promise.resolve(false);
  return bcrypt.compare(plain, this.passwordHash);
};

userSchema.methods.toPublicJSON = function () {
  return {
    id: this._id,
    email: this.email,
    name: this.name,
    designation: this.designation,
    avatarUrl: this.avatarUrl,
    coverUrl: this.coverUrl,
    bio: this.bio,
    location: this.location,
    skills: this.skills,
    categories: this.categories,
    portfolio: this.portfolio,
    socials: this.socials,
    currency: this.currency || 'USD',
    emailVerified: this.emailVerified,
    createdAt: this.createdAt,
  };
};

module.exports = mongoose.model('User', userSchema);
