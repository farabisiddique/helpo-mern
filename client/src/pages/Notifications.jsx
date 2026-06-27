import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Tab, Tabs } from 'react-bootstrap';
import { api } from '../api/client';

const ICON = {
  bid_placed:      'bi-cash-coin',
  bid_accepted:    'bi-check-circle-fill',
  bid_rejected:    'bi-x-circle',
  order_completed: 'bi-flag-fill',
  work_submitted:  'bi-box-arrow-up',
  revision_requested: 'bi-arrow-counterclockwise',
  order_verified:  'bi-patch-check-fill',
  order_cancelled: 'bi-slash-circle',
  review_received: 'bi-star-fill',
};

export default function Notifications() {
  const [items, setItems] = useState(null);
  const [unread, setUnread] = useState(0);
  const [error, setError] = useState(null);
  const [tab, setTab] = useState('all');
  const navigate = useNavigate();

  const load = useCallback(async () => {
    try {
      const data = await api('/notifications?limit=100');
      setItems(data.notifications || []);
      setUnread(data.unreadCount || 0);
    } catch (err) {
      setError(err.message);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const filtered = useMemo(() => {
    if (!items) return null;
    return tab === 'unread' ? items.filter((n) => !n.read) : items;
  }, [items, tab]);

  const grouped = useMemo(() => {
    if (!filtered) return null;
    const groups = { Today: [], Yesterday: [], 'This week': [], Earlier: [] };
    const now = new Date();
    const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const dayMs = 24 * 60 * 60 * 1000;
    for (const n of filtered) {
      const t = new Date(n.createdAt).getTime();
      if (t >= startOfDay.getTime()) groups['Today'].push(n);
      else if (t >= startOfDay.getTime() - dayMs) groups['Yesterday'].push(n);
      else if (t >= startOfDay.getTime() - 7 * dayMs) groups['This week'].push(n);
      else groups['Earlier'].push(n);
    }
    return groups;
  }, [filtered]);

  async function onItemClick(n) {
    if (!n.read) {
      setItems((xs) => xs.map((x) => x._id === n._id ? { ...x, read: true } : x));
      setUnread((c) => Math.max(0, c - 1));
      try { await api(`/notifications/${n._id}/read`, { method: 'POST' }); } catch {}
    }
    if (n.link) navigate(n.link);
  }

  async function markAllRead() {
    setItems((xs) => xs.map((x) => ({ ...x, read: true })));
    setUnread(0);
    try { await api('/notifications/read-all', { method: 'POST' }); } catch {}
  }

  if (error) return <div className="page-container"><div className="alert alert-danger">{error}</div></div>;
  if (!items) return <div className="page-container"><p className="text-muted">Loading…</p></div>;

  return (
    <div className="page-container" style={{ maxWidth: 800 }}>
      <div className="d-flex justify-content-between align-items-start flex-wrap gap-3 mb-3">
        <div>
          <h1 className="section-title fontInter mb-0">Notifications</h1>
          <p className="section-sub mb-0">
            {unread > 0 ? `${unread} unread` : 'All caught up.'}
          </p>
        </div>
        {unread > 0 && (
          <button onClick={markAllRead} className="btn btn-outline-dark btn-sm">
            Mark all as read
          </button>
        )}
      </div>

      <Tabs activeKey={tab} onSelect={(k) => setTab(k)} className="profileTabBtnCont border-0 mb-3">
        <Tab eventKey="all" title={`All (${items.length})`} tabClassName="profileTabBtn" />
        <Tab eventKey="unread" title={`Unread (${unread})`} tabClassName="profileTabBtn" />
      </Tabs>

      {filtered.length === 0 ? (
        <div className="empty-card">
          <h3>{tab === 'unread' ? 'No unread notifications' : 'No notifications yet'}</h3>
          <p>
            {tab === 'unread'
              ? "You're all caught up."
              : <>Activity on your <Link to="/orders/mine">orders</Link> and <Link to="/bids/mine">bids</Link> will show up here.</>}
          </p>
        </div>
      ) : (
        Object.entries(grouped).map(([label, list]) =>
          list.length === 0 ? null : (
            <section key={label} className="mb-4">
              <h6 className="text-muted small text-uppercase mb-2">{label}</h6>
              <div className="bg-white border rounded-3 overflow-hidden">
                {list.map((n) => (
                  <NotifItem key={n._id} n={n} onClick={() => onItemClick(n)} />
                ))}
              </div>
            </section>
          )
        )
      )}
    </div>
  );
}

function NotifItem({ n, onClick }) {
  const icon = ICON[n.type] || 'bi-bell';
  return (
    <button
      type="button"
      onClick={onClick}
      className="w-100 text-start border-0 px-3 py-3 d-flex gap-3 align-items-start"
      style={{
        borderBottom: '1px solid #f0f0f0',
        background: n.read ? '#fff' : '#f5f3ff',
        cursor: 'pointer',
      }}
    >
      <i className={`bi ${icon} mt-1`} style={{ color: n.read ? '#888' : '#4f46e5', fontSize: '1.3rem' }}></i>
      <div className="flex-grow-1">
        <div style={{ fontWeight: n.read ? 400 : 600 }}>{n.title}</div>
        <div className="tiny text-muted mt-1">{timeAgo(n.createdAt)}</div>
      </div>
      {!n.read && (
        <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#4f46e5', marginTop: 10 }}></span>
      )}
    </button>
  );
}

function timeAgo(iso) {
  if (!iso) return '';
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min${mins === 1 ? '' : 's'} ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? '' : 's'} ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days} day${days === 1 ? '' : 's'} ago`;
  return new Date(iso).toLocaleDateString();
}
