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

// GeoJSON Point for map/radius search. Stored as [longitude, latitude] per the
// GeoJSON spec (NOT [lat, lng]). We only ever set this when we have real
// coordinates — the subdoc defaults to `undefined` and `coordinates` has no
// array default, so users without a location aren't written with an empty
// `coordinates: []`, which would break the sparse 2dsphere index below.
const geoSchema = new mongoose.Schema(
  {
    type: { type: String, enum: ['Point'], default: 'Point' },
    coordinates: { type: [Number], default: undefined }, // [lng, lat]
  },
  { _id: false }
);

// Round coordinates to ~110 m so we never publish a helper's exact home pin.
// Precise enough for a 5 km radius search; coarse enough to preserve privacy.
function round3(n) {
  return typeof n === 'number' ? Math.round(n * 1000) / 1000 : null;
}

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
    // Coordinates for the map/"helpers near me" radius search. Set alongside
    // `location` when the user picks a place. Absent for users who never set one.
    geo: { type: geoSchema, default: undefined },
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

// 2dsphere index powers the $geoNear radius query in GET /api/users/nearby.
// Docs without a `geo` field simply aren't indexed (and never match), which is
// exactly the "only helpers who set a location show up" behaviour we want.
userSchema.index({ geo: '2dsphere' });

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
    // Rounded (approximate) coordinates so the profile/map can place a pin
    // without exposing an exact address. null when no location is set.
    lat: round3(this.geo?.coordinates?.[1]),
    lng: round3(this.geo?.coordinates?.[0]),
    emailVerified: this.emailVerified,
    createdAt: this.createdAt,
  };
};

module.exports = mongoose.model('User', userSchema);
