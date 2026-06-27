import { Money } from '../context/CurrencyContext';

/**
 * Shows what a helper actually nets on a bid after the platform fee.
 * `amount` is the bid in USD; `platformFeePercent` comes from /settings/public.
 */
export default function BidBreakdown({ amount, platformFeePercent }) {
  const a = Number(amount);
  if (!Number.isFinite(a) || a <= 0 || platformFeePercent == null) return null;

  const fee = Math.round(a * platformFeePercent) / 100; // a * pct/100, to cents
  const net = Math.round((a - fee) * 100) / 100;

  return (
    <div className="bg-light border rounded-3 p-3 mb-3">
      <div className="d-flex justify-content-between">
        <span>You bid</span>
        <strong><Money usd={a} /></strong>
      </div>
      <div className="d-flex justify-content-between text-muted">
        <span>Platform fee ({platformFeePercent}%)</span>
        <span>− <Money usd={fee} /></span>
      </div>
      <hr className="my-2" />
      <div className="d-flex justify-content-between">
        <span className="fw-semibold">You receive</span>
        <strong className="text-success"><Money usd={net} /></strong>
      </div>
    </div>
  );
}
