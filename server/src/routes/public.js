const express = require('express');
const { getSettings } = require('../lib/settings');
const { getRates } = require('../lib/fx');

const router = express.Router();

// GET /api/settings/public — the non-sensitive settings the client needs to
// render money UI (platform fee for the bid breakdown, withdrawal minimum).
router.get('/settings/public', async (req, res, next) => {
  try {
    const { platformFeePercent, minWithdrawalAmount } = await getSettings();
    return res.json({ platformFeePercent, minWithdrawalAmount });
  } catch (err) {
    next(err);
  }
});

// GET /api/fx/rates — live USD-base exchange rates for display conversion.
router.get('/fx/rates', async (req, res, next) => {
  try {
    const rates = await getRates();
    return res.json({ base: 'USD', rates });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
