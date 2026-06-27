import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client';
import { Money } from '../context/CurrencyContext';

export default function BidsMine() {
  const [bids, setBids] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    api('/bids/mine')
      .then((data) => setBids(data.bids))
      .catch((e) => setError(e.message));
  }, []);

  if (error) return <div className="page-container"><div className="alert alert-danger">{error}</div></div>;
  if (!bids) return <div className="page-container"><p className="text-muted">Loading…</p></div>;

  return (
    <div className="page-container">
      <h1 className="section-title fontInter">My bids</h1>
      <p className="section-sub">Offers you've made on other people's orders.</p>

      {bids.length === 0 ? (
        <div className="empty-card">
          <h3>No bids yet</h3>
          <p><Link to="/orders">Browse open orders</Link> to find work to bid on.</p>
        </div>
      ) : (
        <div className="d-flex flex-column gap-3">
          {bids.map((b) => (
            <Link key={b._id} to={`/orders/${b.orderId._id}`} className="order-card">
              <div className="d-flex justify-content-between align-items-start gap-3 flex-wrap">
                <h5 className="fw-bold m-0">{b.orderId.title}</h5>
                <span className={`status-pill ${b.status}`}>{b.status}</span>
              </div>
              <div className="d-flex flex-wrap gap-3 small text-muted mt-2 align-items-center">
                <span>Your bid: <strong><Money usd={b.amount} /></strong></span>
                <span>·</span>
                <span>Order: <span className={`status-pill ${b.orderId.status}`}>{b.orderId.status.replace('_', ' ')}</span></span>
              </div>
              {b.message && <p className="small text-muted mt-2 mb-0" style={{ whiteSpace: 'pre-wrap' }}>{b.message}</p>}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
