/**
 * Read platform settings, with sensible env-var fallbacks. The wallet/escrow
 * code will eventually read from here instead of process.env directly.
 *
 * Returns: { platformFeePercent, minWithdrawalAmount }.
 */
const Setting = require('../models/Setting');

const ENV_FEE = () => Number(process.env.PLATFORM_FEE_PERCENT) || 10;
const ENV_MIN_W = () => Number(process.env.MIN_WITHDRAWAL_AMOUNT) || 10;

async function getSettings() {
  const doc = await Setting.findOne({ key: 'global' }).lean();
  return {
    platformFeePercent: doc?.platformFeePercent ?? ENV_FEE(),
    minWithdrawalAmount: doc?.minWithdrawalAmount ?? ENV_MIN_W(),
  };
}

module.exports = { getSettings };
