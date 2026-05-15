/**
 * Read platform settings. These are owned by the Admin dashboard — the only
 * place to change them is /admin/settings. The constants below are bootstrap
 * fallbacks used when the Settings doc hasn't been seeded yet (e.g. fresh
 * deploy before `npm run seed`). Once an admin saves a value, that takes over.
 *
 * Wallet/escrow code should always read through `getSettings()` rather than
 * touching the model or these constants directly.
 */
const Setting = require('../models/Setting');

const DEFAULT_PLATFORM_FEE_PERCENT = 10;   // % of agreed commission HELPO keeps
const DEFAULT_MIN_WITHDRAWAL_AMOUNT = 10;  // $ a Helper must accrue before withdrawing

async function getSettings() {
  const doc = await Setting.findOne({ key: 'global' }).lean();
  return {
    platformFeePercent: doc?.platformFeePercent ?? DEFAULT_PLATFORM_FEE_PERCENT,
    minWithdrawalAmount: doc?.minWithdrawalAmount ?? DEFAULT_MIN_WITHDRAWAL_AMOUNT,
  };
}

module.exports = {
  getSettings,
  DEFAULT_PLATFORM_FEE_PERCENT,
  DEFAULT_MIN_WITHDRAWAL_AMOUNT,
};
