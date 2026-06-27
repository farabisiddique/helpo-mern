// Client-side money helpers. The platform's base currency is USD — every amount
// the API returns (order/bid amounts, wallet cents) is USD. These helpers only
// affect DISPLAY: converting a USD value into the viewer's chosen currency.

export const SUPPORTED = ['USD', 'EUR', 'BDT'];
export const SYMBOLS = { USD: '$', EUR: '€', BDT: '৳' };

export function fromCents(cents) {
  return (Number(cents) || 0) / 100;
}

export function toCents(usd) {
  return Math.round((Number(usd) || 0) * 100);
}

// Format a USD amount in `currency` using a rates map { USD:1, EUR, BDT }.
export function formatMoney(amountUsd, currency = 'USD', rates = null) {
  const cur = SUPPORTED.includes(currency) ? currency : 'USD';
  const rate = (rates && rates[cur]) || 1;
  const value = (Number(amountUsd) || 0) * rate;
  const symbol = SYMBOLS[cur] || '';
  // BDT is conventionally shown without decimals once converted; others keep 2.
  const fractionDigits = cur === 'BDT' ? 0 : 2;
  const formatted = value.toLocaleString(undefined, {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  });
  return `${symbol}${formatted}`;
}

// Always-USD formatting, for showing the base value alongside a conversion.
export function formatUsd(amountUsd) {
  return `$${(Number(amountUsd) || 0).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

// Best-effort guess of a default display currency from a free-text location.
export function currencyForLocation(location = '') {
  const l = String(location).toLowerCase();
  if (/bangladesh|dhaka|chittagong|chattogram|sylhet|khulna|rajshahi|barisal|\bbd\b/.test(l)) {
    return 'BDT';
  }
  const euHints = [
    'germany', 'france', 'spain', 'italy', 'netherlands', 'belgium', 'austria',
    'portugal', 'ireland', 'finland', 'greece', 'slovakia', 'slovenia', 'estonia',
    'latvia', 'lithuania', 'luxembourg', 'malta', 'cyprus', 'croatia', 'europe',
    'euro', 'berlin', 'paris', 'madrid', 'rome', 'amsterdam', 'brussels', 'vienna',
    'lisbon', 'dublin', 'helsinki', 'athens', 'munich', 'milan', 'barcelona',
  ];
  if (euHints.some((c) => l.includes(c))) return 'EUR';
  return 'USD';
}
