import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client';
import { Money } from '../context/CurrencyContext';

export default function OrdersMine() {
  const [orders, setOrders] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    api('/orders/mine')
      .then((data) => setOrders(data.orders))
      .catch((e) => setError(e.message));
  }, []);

  if (error) return <div className="page-container"><div className="alert alert-danger">{error}</div></div>;
  if (!orders) return <div className="page-container"><p className="text-muted">Loading…</p></div>;

  return (
    <div className="page-container">
      <div className="d-flex justify-content-between align-items-start flex-wrap gap-3 mb-3">
        <div>
          <h1 className="section-title fontInter">My orders</h1>
          <p className="section-sub">Requests you've posted and the bids on them.</p>
        </div>
        <Link to="/orders/new" className="btn blackBtn">
          <i className="bi bi-plus-lg me-1"></i> Post a new request
        </Link>
      </div>

      {orders.length === 0 ? (
        <div className="empty-card">
          <h3>You haven't posted any orders yet</h3>
          <p>Click <em>Post a new request</em> to get started.</p>
        </div>
      ) : (
        <div className="d-flex flex-column gap-3">
          {orders.map((o) => (
            <Link key={o._id} to={`/orders/${o._id}`} className="order-card">
              <div className="d-flex justify-content-between align-items-start gap-3 flex-wrap">
                <h5 className="fw-bold m-0">{o.title}</h5>
                <span className={`status-pill ${o.status}`}>{o.status.replace('_', ' ')}</span>
              </div>
              <div className="d-flex flex-wrap gap-3 small text-muted mt-2">
                <span>{o.bidCount} bid{o.bidCount === 1 ? '' : 's'}</span>
                <span>·</span>
                <span>Max <Money usd={o.maxCommission} /></span>
                {o.agreedCommission != null && (
                  <>
                    <span>·</span>
                    <span>Agreed <Money usd={o.agreedCommission} /></span>
                  </>
                )}
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
