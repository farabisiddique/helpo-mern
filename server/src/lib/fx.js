/**
 * Foreign-exchange rates for DISPLAY ONLY. The platform's base/ledger currency
 * is USD — all wallet balances, escrow, and order amounts are stored in USD.
 * EUR and BDT are never stored; they're computed for presentation from these
 * rates (USD -> currency multipliers).
 *
 * Source: a free, keyless live API (open.er-api.com by default). Results are
 * cached in memory for an hour and the last-good set is persisted on the
 * Setting singleton so a brief API outage doesn't break the UI. If everything
 * fails we fall back to hard-coded approximate rates.
 */
const Setting = require('../models/Setting');

const SUPPORTED = ['USD', 'EUR', 'BDT'];
const FX_API_URL = process.env.FX_API_URL || 'https://open.er-api.com/v6/latest/USD';
const CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour

// Last-resort fallback (approximate) if the API is down and nothing is cached.
const FALLBACK_RATES = { USD: 1, EUR: 0.92, BDT: 117 };

let cache = { rates: null, at: 0 };

async function fetchFromApi() {
  const res = await fetch(FX_API_URL);
  if (!res.ok) throw new Error(`FX API responded ${res.status}`);
  const data = await res.json();
  // open.er-api.com uses `rates`; some APIs use `conversion_rates`.
  const raw = data.rates || data.conversion_rates || {};
  const rates = { USD: 1 };
  for (const c of SUPPORTED) {
    if (typeof raw[c] === 'number') rates[c] = raw[c];
  }
  if (!rates.EUR || !rates.BDT) throw new Error('FX API missing required currencies');
  return rates;
}

/**
 * Returns { USD: 1, EUR: <rate>, BDT: <rate> } — multiply a USD amount by the
 * rate to get the amount in that currency.
 */
async function getRates() {
  const now = Date.now();
  if (cache.rates && now - cache.at < CACHE_TTL_MS) return cache.rates;

  try {
    const rates = await fetchFromApi();
    cache = { rates, at: now };
    // Persist last-good as a fallback — fire and forget.
    Setting.updateOne(
      { key: 'global' },
      { $set: { fxRates: rates, fxRatesAt: new Date() } },
      { upsert: true }
    ).catch(() => {});
    return rates;
  } catch (err) {
    if (cache.rates) return cache.rates; // stale-but-usable in-memory copy
    try {
      const doc = await Setting.findOne({ key: 'global' }).lean();
      if (doc?.fxRates?.EUR && doc?.fxRates?.BDT) {
        cache = { rates: doc.fxRates, at: now };
        return doc.fxRates;
      }
    } catch {
      /* ignore — fall through to hard fallback */
    }
    return FALLBACK_RATES;
  }
}

// Convert a USD amount into `to` currency using a rates object.
function convert(amountUsd, to, rates) {
  const rate = (rates && rates[to]) || FALLBACK_RATES[to] || 1;
  return amountUsd * rate;
}

module.exports = { getRates, convert, SUPPORTED, FALLBACK_RATES };
