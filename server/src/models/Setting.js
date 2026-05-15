const mongoose = require('mongoose');

/**
 * Platform-wide settings. We use a singleton document keyed on `key: 'global'`
 * so we never need to migrate to a multi-row model — every setting just becomes
 * a field on this one doc.
 *
 * Values here SHADOW the env-var defaults. Read with `getSettings()` in
 * `server/src/lib/settings.js`, which merges DB values over env fallbacks.
 */
const settingSchema = new mongoose.Schema(
  {
    key: { type: String, default: 'global', unique: true, index: true },
    platformFeePercent: { type: Number, default: null },
    minWithdrawalAmount: { type: Number, default: null },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Setting', settingSchema);
