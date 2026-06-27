import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { Stars, StarsInput } from '../components/Stars';
import { Money } from '../context/CurrencyContext';
import BidBreakdown from '../components/BidBreakdown';
import AttachmentUploader from '../components/AttachmentUploader';
import SubmissionTimeline from '../components/SubmissionTimeline';

function MessageButton({ orderId, helperId, label = 'Message', className = 'btn btn-outline-dark btn-sm' }) {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);

  async function open() {
    if (busy) return;
    setBusy(true);
    try {
      const res = await api('/chat/threads', {
        method: 'POST',
        body: { orderId, helperId },
      });
      navigate(`/messages/${res.thread.id}`);
    } catch (err) {
      alert(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <button type="button" className={className} onClick={open} disabled={busy} title="Open chat">
      <i className="bi bi-chat-left-text"></i> {busy ? '…' : label}
    </button>
  );
}

export default function OrderDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    try {
      const res = await api(`/orders/${id}`);
      setData(res);
    } catch (err) {
      setError(err.message);
    }
  }, [id]);

  useEffect(() => { load(); }, [load]);

  if (error) return <div className="page-container"><div className="alert alert-danger">{error}</div></div>;
  if (!data) return <div className="page-container"><p className="text-muted">Loading…</p></div>;

  const { order, bids, reviews = [], submissions = [], viewerIsSeeker } = data;
  const isAssignedHelper = order.helperId && order.helperId._id === user?.id;
  const myExistingBid = bids.find((b) => b.helperId._id === user?.id);

  return (
    <div className="page-container">
      <div className="bg-white border rounded-3 p-4 mb-4">
        <div className="d-flex flex-wrap gap-2 mb-2">
          <span className={`status-pill ${order.status}`}>{order.status.replace('_', ' ')}</span>
          {order.category && <span className="badge bg-light text-dark">{order.category}</span>}
        </div>
        <h1 className="fontInter fw-bold mb-2">{order.title}</h1>
        <div className="d-flex align-items-center gap-2 small text-muted mb-3">
          <div
            className="rounded-circle bg-dark text-white d-flex align-items-center justify-content-center"
            style={{ width: 32, height: 32, fontSize: 12, fontWeight: 600 }}
          >
            {(order.seekerId.name || '?').slice(0, 1).toUpperCase()}
          </div>
          <span>Posted by <Link to={`/users/${order.seekerId._id}`} className="text-dark fw-bold">{order.seekerId.name}</Link></span>
          {order.seekerId.location && <><span>·</span><span>{order.seekerId.location}</span></>}
        </div>
        <div className="d-flex flex-wrap gap-4">
          <div>
            <div className="text-muted small">Max commission</div>
            <strong><Money usd={order.maxCommission} /></strong>
          </div>
          {order.agreedCommission != null && (
            <div>
              <div className="text-muted small">Agreed commission{order.escrowStatus === 'held' ? ' (in escrow)' : ''}</div>
              <strong><Money usd={order.agreedCommission} /></strong>
            </div>
          )}
        </div>
      </div>

      <div className="bg-white border rounded-3 p-4 mb-4">
        <h3 className="fontInter fw-bold">Description</h3>
        <p style={{ whiteSpace: 'pre-wrap', margin: 0 }}>{order.description}</p>
      </div>

      {!user && order.status === 'open' && (
        <div className="alert alert-info">
          <strong>Want to bid on this order?</strong>{' '}
          <Link to="/register">Create an account</Link> or <Link to="/login">log in</Link>.
        </div>
      )}

      {user && viewerIsSeeker && <SeekerView order={order} bids={bids} submissions={submissions} reload={load} />}
      {user && !viewerIsSeeker && isAssignedHelper && (
        <HelperAssignedView order={order} myBid={myExistingBid} submissions={submissions} reload={load} />
      )}
      {user && !viewerIsSeeker && !isAssignedHelper && (
        <BidderView order={order} myBid={myExistingBid} reload={load} />
      )}

      {order.status === 'verified' && (
        <ReviewsSection
          order={order}
          reviews={reviews}
          viewerIsSeeker={viewerIsSeeker}
          isAssignedHelper={isAssignedHelper}
          viewerId={user?.id}
          reload={load}
        />
      )}
    </div>
  );
}

function ReviewsSection({ order, reviews, viewerIsSeeker, isAssignedHelper, viewerId, reload }) {
  const myReview = reviews.find((r) => r.reviewerId._id === viewerId);
  const counterpartyReview = reviews.find((r) => r.reviewerId._id !== viewerId);
  const canReview = (viewerIsSeeker || isAssignedHelper) && !myReview;
  const counterpartyName = viewerIsSeeker
    ? (order.helperId?.name || 'the Helper')
    : order.seekerId.name;

  return (
    <section className="mt-4">
      <h3 className="fontInter fw-bold">Reviews</h3>

      {canReview && (
        <ReviewForm orderId={order._id} revieweeName={counterpartyName} onSubmitted={reload} />
      )}

      {reviews.length === 0 && !canReview && (
        <div className="empty-card mt-3">
          <h3>No reviews yet</h3>
          <p>Both parties can leave a review now that this order is verified.</p>
        </div>
      )}

      <div className="d-flex flex-column gap-3 mt-3">
        {reviews.map((r) => (
          <ReviewCard key={r._id} review={r} mine={r.reviewerId._id === viewerId} />
        ))}
      </div>

      {!canReview && counterpartyReview === undefined && reviews.length > 0 && (viewerIsSeeker || isAssignedHelper) && (
        <p className="small text-muted mt-2">{counterpartyName} hasn't left a review yet.</p>
      )}
    </section>
  );
}

function ReviewCard({ review, mine }) {
  return (
    <div className="bg-white border rounded-3 p-3">
      <div className="d-flex justify-content-between align-items-start gap-2 flex-wrap">
        <div className="d-flex align-items-center gap-2">
          <div
            className="rounded-circle bg-dark text-white d-flex align-items-center justify-content-center"
            style={{ width: 36, height: 36, fontSize: 13, fontWeight: 600 }}
          >
            {(review.reviewerId.name || '?').slice(0, 1).toUpperCase()}
          </div>
          <div>
            <Link to={`/users/${review.reviewerId._id}`} className="fw-bold text-dark">
              {review.reviewerId.name}
            </Link>
            {review.reviewerId.designation && (
              <div className="tiny text-muted">{review.reviewerId.designation}</div>
            )}
          </div>
        </div>
        <div className="d-flex align-items-center gap-2">
          <Stars value={review.rating} />
          {mine && <span className="badge bg-light text-dark">Your review</span>}
        </div>
      </div>
      {review.text && <p className="small mt-2 mb-0" style={{ whiteSpace: 'pre-wrap' }}>{review.text}</p>}
    </div>
  );
}

function ReviewForm({ orderId, revieweeName, onSubmitted }) {
  const [rating, setRating] = useState(0);
  const [text, setText] = useState('');
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  async function onSubmit(e) {
    e.preventDefault();
    setError(null);
    if (!rating) { setError('Please pick a star rating.'); return; }
    setSubmitting(true);
    try {
      await api(`/orders/${orderId}/reviews`, {
        method: 'POST',
        body: { rating, text },
      });
      await onSubmitted();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="bg-white border rounded-3 p-3 mt-3">
      <h5 className="fw-bold m-0 mb-2">Leave a review for {revieweeName}</h5>
      <form onSubmit={onSubmit}>
        <div className="mb-2">
          <StarsInput value={rating} onChange={setRating} />
        </div>
        <textarea
          className="form-control mb-2"
          rows={3}
          maxLength={2000}
          placeholder="What was the experience like?"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        {error && <div className="alert alert-danger py-2">{error}</div>}
        <button type="submit" disabled={submitting} className="btn blackBtn">
          {submitting ? 'Submitting…' : 'Submit review'}
        </button>
      </form>
    </div>
  );
}

async function safePost(path, reload, message = 'Are you sure?') {
  if (!confirm(message)) return;
  try {
    await api(path, { method: 'POST' });
    await reload();
  } catch (err) {
    alert(err.message);
  }
}

// Shared form for a Helper delivery or a Seeker revision request: a note +
// file attachments. Requires at least a note or one file.
function SubmissionForm({ heading, hint, submitLabel, path, reload }) {
  const [text, setText] = useState('');
  const [attachments, setAttachments] = useState([]);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e) {
    e.preventDefault();
    setError(null);
    if (!text.trim() && attachments.length === 0) {
      setError('Add a note or attach at least one file.');
      return;
    }
    setBusy(true);
    try {
      await api(path, { method: 'POST', body: { text: text.trim(), attachments } });
      setText('');
      setAttachments([]);
      await reload();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="bg-white border rounded-3 p-3 mt-2">
      {heading && <h6 className="fw-bold mb-2">{heading}</h6>}
      <textarea
        className="form-control mb-2"
        rows={3}
        maxLength={5000}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={hint}
      />
      <AttachmentUploader value={attachments} onChange={setAttachments} />
      {error && <div className="alert alert-danger py-2 mt-2 mb-0">{error}</div>}
      <button type="submit" className="btn blackBtn mt-2" disabled={busy}>
        {busy ? 'Sending…' : submitLabel}
      </button>
    </form>
  );
}

function SeekerView({ order, bids, submissions, reload }) {
  const [showRevision, setShowRevision] = useState(false);

  async function acceptBid(bidId) {
    if (!confirm('Accept this bid? The escrow held for this order drops to the agreed amount and the difference is refunded to your wallet.')) return;
    try {
      await api(`/bids/${bidId}/accept`, { method: 'POST' });
      await reload();
    } catch (err) {
      alert(err.message);
    }
  }

  return (
    <>
      {order.status === 'completed' && (
        <div className="bg-white border rounded-3 p-4 mb-3">
          <h3 className="fontInter fw-bold m-0">Review the submitted work</h3>
          <p className="text-muted mt-1 mb-3">
            Check the latest delivery below. Release payment if you're satisfied, or send it back with notes for changes.
          </p>
          <div className="d-flex gap-2 flex-wrap">
            <button
              className="btn btn-success"
              onClick={() => safePost(`/orders/${order._id}/verify`, reload, 'Mark the work done and release payment to the Helper now? This cannot be undone.')}
            >
              <i className="bi bi-check2-circle"></i> Mark work done & release payment
            </button>
            <button className="btn btn-outline-dark" onClick={() => setShowRevision((s) => !s)}>
              <i className="bi bi-arrow-counterclockwise"></i> Request a revision
            </button>
          </div>
          {showRevision && (
            <SubmissionForm
              heading="Request a revision"
              hint="What needs changing? Attach reference files if helpful."
              submitLabel="Send revision request"
              path={`/orders/${order._id}/revision`}
              reload={reload}
            />
          )}
        </div>
      )}

      {order.status === 'in_progress' && (
        <div className="alert alert-primary">
          The Helper is working on this order. You'll be notified when they submit the work for review.
        </div>
      )}

      {order.status === 'verified' && (
        <div className="alert alert-success">
          You marked this order done. The payment has been released to the Helper.
        </div>
      )}

      {order.status === 'open' && (
        <div className="mb-3">
          <button
            className="btn btn-outline-danger btn-sm"
            onClick={() => safePost(`/orders/${order._id}/cancel`, reload, 'Cancel this order? The escrowed budget will be refunded to your wallet.')}
          >
            Cancel this order
          </button>
        </div>
      )}

      <SubmissionTimeline submissions={submissions} />

      <h3 className="fontInter fw-bold mt-4">Bids ({bids.length})</h3>
      {bids.length === 0 && (
        <div className="empty-card mt-3">
          <h3>No bids yet</h3>
          <p>Helpers will start bidding once they spot your order.</p>
        </div>
      )}
      <div className="d-flex flex-column gap-3 mt-3">
        {bids.map((b) => (
          <div key={b._id} className="bg-white border rounded-3 p-3">
            <div className="d-flex justify-content-between align-items-start flex-wrap gap-2">
              <div className="d-flex align-items-center gap-2">
                <div
                  className="rounded-circle bg-dark text-white d-flex align-items-center justify-content-center"
                  style={{ width: 40, height: 40, fontSize: 14, fontWeight: 600 }}
                >
                  {(b.helperId.name || '?').slice(0, 1).toUpperCase()}
                </div>
                <div>
                  <Link to={`/users/${b.helperId._id}`} className="fw-bold text-dark">{b.helperId.name}</Link>
                  {b.helperId.location && <div className="tiny text-muted">{b.helperId.location}</div>}
                </div>
              </div>
              <div className="d-flex align-items-center gap-2">
                <strong style={{ fontSize: '1.1rem' }}><Money usd={b.amount} /></strong>
                <span className={`status-pill ${b.status}`}>{b.status}</span>
              </div>
            </div>
            {b.message && <p className="small mt-2 mb-2" style={{ whiteSpace: 'pre-wrap' }}>{b.message}</p>}
            <div className="d-flex gap-2 flex-wrap">
              <MessageButton orderId={order._id} helperId={b.helperId._id} />
              {b.status === 'pending' && order.status === 'open' && (
                <>
                  <button className="btn btn-success btn-sm" onClick={() => acceptBid(b._id)}>
                    Accept bid
                  </button>
                  <button className="btn btn-outline-secondary btn-sm" onClick={() => safePost(`/bids/${b._id}/reject`, reload)}>
                    Reject
                  </button>
                </>
              )}
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

function HelperAssignedView({ order, myBid, submissions, reload }) {
  const [showSubmit, setShowSubmit] = useState(false);
  const hasDelivered = submissions.some((s) => s.type === 'delivery');

  return (
    <>
      <div className="alert alert-primary">
        <h3 className="fontInter fw-bold">You're assigned to this order</h3>
        {myBid && <p className="mb-2">Your accepted bid: <strong><Money usd={myBid.amount} /></strong></p>}
        <div className="d-flex gap-2 flex-wrap">
          {myBid && <MessageButton orderId={order._id} helperId={myBid.helperId._id} label="Message seeker" className="btn btn-outline-primary btn-sm" />}
          {order.status === 'in_progress' && (
            <button className="btn blackBtn" onClick={() => setShowSubmit((s) => !s)}>
              <i className="bi bi-box-arrow-up"></i> {hasDelivered ? 'Resubmit work' : 'Submit work'}
            </button>
          )}
        </div>
        {order.status === 'completed' && <p className="mb-0 mt-2">Work submitted — waiting for the Seeker to review.</p>}
        {order.status === 'verified' && <p className="mb-0 mt-2">Verified — the payment has been released to your wallet.</p>}
      </div>

      {order.status === 'in_progress' && showSubmit && (
        <SubmissionForm
          heading={hasDelivered ? 'Resubmit your work' : 'Submit your work'}
          hint="Add finishing notes — what you did, how to use it, anything the seeker should know."
          submitLabel="Submit to seeker"
          path={`/orders/${order._id}/submit`}
          reload={reload}
        />
      )}

      <SubmissionTimeline submissions={submissions} />
    </>
  );
}

function BidderView({ order, myBid, reload }) {
  const [amount, setAmount] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [platformFeePercent, setPlatformFeePercent] = useState(null);

  useEffect(() => {
    api('/settings/public')
      .then((d) => setPlatformFeePercent(d.platformFeePercent))
      .catch(() => {});
  }, []);

  async function submitBid(e) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await api(`/orders/${order._id}/bids`, {
        method: 'POST',
        body: { amount: Number(amount), message },
      });
      await reload();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function withdrawBid() {
    if (!confirm('Withdraw your bid?')) return;
    try {
      await api(`/bids/${myBid._id}/withdraw`, { method: 'POST' });
      await reload();
    } catch (err) {
      alert(err.message);
    }
  }

  if (myBid) {
    return (
      <div className="bg-white border rounded-3 p-4">
        <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-2">
          <h3 className="fontInter fw-bold m-0">Your bid</h3>
          <span className={`status-pill ${myBid.status}`}>{myBid.status}</span>
        </div>
        <p>Amount: <strong><Money usd={myBid.amount} /></strong></p>
        <BidBreakdown amount={myBid.amount} platformFeePercent={platformFeePercent} />
        {myBid.message && <p className="text-muted small" style={{ whiteSpace: 'pre-wrap' }}>{myBid.message}</p>}
        <div className="d-flex gap-2 flex-wrap">
          <MessageButton orderId={order._id} helperId={myBid.helperId._id} label="Message seeker" />
          {myBid.status === 'pending' && (
            <button className="btn btn-outline-danger btn-sm" onClick={withdrawBid}>Withdraw bid</button>
          )}
        </div>
      </div>
    );
  }

  if (order.status !== 'open') {
    return (
      <div className="empty-card">
        <h3>This order is no longer accepting bids</h3>
        <p>Status: <span className={`status-pill ${order.status}`}>{order.status.replace('_', ' ')}</span></p>
      </div>
    );
  }

  return (
    <div className="bg-white border rounded-3 p-4">
      <h3 className="fontInter fw-bold">Place a bid</h3>
      <form onSubmit={submitBid}>
        <div className="mb-3">
          <label htmlFor="amount" className="form-label fw-semibold">
            Your commission (USD) <span className="text-muted small">(max <Money usd={order.maxCommission} />)</span>
          </label>
          <input
            id="amount"
            type="number"
            min="0"
            max={order.maxCommission}
            step="0.01"
            className="form-control"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            required
          />
        </div>
        {amount && Number(amount) > 0 && (
          <BidBreakdown amount={amount} platformFeePercent={platformFeePercent} />
        )}
        <div className="mb-3">
          <label htmlFor="message" className="form-label fw-semibold">
            Message <span className="text-muted small">(optional — pitch yourself)</span>
          </label>
          <textarea
            id="message"
            className="form-control"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            rows={4}
            maxLength={2000}
            placeholder="Why you're a good fit for this order…"
          />
        </div>
        {error && <div className="alert alert-danger py-2">{error}</div>}
        <button type="submit" disabled={submitting} className="btn blackBtn">
          {submitting ? 'Submitting…' : 'Submit bid'}
        </button>
      </form>
    </div>
  );
}
