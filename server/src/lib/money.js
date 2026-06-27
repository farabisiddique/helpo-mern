/**
 * Money helpers. The wallet/escrow/ledger code stores money as INTEGER USD
 * cents to avoid floating-point drift. Order.maxCommission / Bid.amount remain
 * plain USD numbers in their own models — convert at the boundary with these.
 */

// 12.34 (USD) -> 1234 (cents). Rounds to the nearest cent.
function toCents(usd) {
  return Math.round(Number(usd) * 100);
}

// 1234 (cents) -> 12.34 (USD).
function fromCents(cents) {
  return Math.round(Number(cents)) / 100;
}

// Round a USD amount to 2 decimals (cents precision).
function round2(usd) {
  return Math.round(Number(usd) * 100) / 100;
}

module.exports = { toCents, fromCents, round2 };
