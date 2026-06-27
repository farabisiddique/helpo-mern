import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Dropdown } from 'react-bootstrap';
import { api } from '../api/client';
import { useAuth } from '../auth/AuthContext';

const POLL_MS = 30 * 1000;

export default function NotificationsBell() {
  const { user } = useAuth();
  const [items, setItems] = useState([]);
  const [unread, setUnread] = useState(0);
  const navigate = useNavigate();
  const timerRef = useRef(null);

  const load = useCallback(async () => {
    if (!user) return;
    try {
      const data = await api('/notifications?limit=15');
      setItems(data.notifications || []);
      setUnread(data.unreadCount || 0);
    } catch {
      // Silent — bell shouldn't block the rest of the app on a transient API hiccup.
    }
  }, [user]);

  // Initial load + polling + refetch on focus.
  useEffect(() => {
    if (!user) {
      setItems([]); setUnread(0);
      return;
    }
    load();
    timerRef.current = setInterval(load, POLL_MS);
    const onFocus = () => load();
    window.addEventListener('focus', onFocus);
    return () => {
      clearInterval(timerRef.current);
      window.removeEventListener('focus', onFocus);
    };
  }, [user, load]);

  if (!user) return null;

  async function onItemClick(n) {
    // Optimistic mark-as-read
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

  return (
    <Dropdown align="end" autoClose="outside">
      <Dropdown.Toggle as="a" className="nav-link fontInter position-relative" style={{ cursor: 'pointer' }} bsPrefix="x">
        <i className="bi bi-bell-fill text-light"></i>
        {unread > 0 && (
          <span
            className="position-absolute translate-middle badge rounded-pill bg-danger"
            style={{ top: 8, right: -2, fontSize: '0.65rem', padding: '3px 6px' }}
          >
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </Dropdown.Toggle>
      <Dropdown.Menu style={{ width: 360, maxHeight: 520, overflowY: 'auto', padding: 0 }}>
        <div className="d-flex align-items-center justify-content-between px-3 py-2 border-bottom sticky-top bg-white">
          <strong>Notifications</strong>
          {unread > 0 && (
            <button onClick={markAllRead} className="btn btn-link btn-sm p-0">Mark all as read</button>
          )}
        </div>
        {items.length === 0 ? (
          <div className="p-4 text-center text-muted small">You're all caught up.</div>
        ) : (
          items.map((n) => <NotifRow key={n._id} n={n} onClick={() => onItemClick(n)} />)
        )}
        <div className="px-3 py-2 border-top text-center sticky-bottom bg-white">
          <Link to="/notifications" className="small">View all notifications</Link>
        </div>
      </Dropdown.Menu>
    </Dropdown>
  );
}

function NotifRow({ n, onClick }) {
  const icon = ICON[n.type] || 'bi-bell';
  return (
    <button
      type="button"
      onClick={onClick}
      className="w-100 text-start border-0 bg-transparent px-3 py-2 d-flex gap-2 align-items-start notif-row"
      style={{ borderBottom: '1px solid #eee', background: n.read ? 'transparent' : '#f5f3ff', cursor: 'pointer' }}
    >
      <i className={`bi ${icon} mt-1`} style={{ color: n.read ? '#888' : '#4f46e5', fontSize: '1.1rem' }}></i>
      <div className="flex-grow-1">
        <div className="small" style={{ fontWeight: n.read ? 400 : 600 }}>{n.title}</div>
        <div className="tiny text-muted">{timeAgo(n.createdAt)}</div>
      </div>
      {!n.read && <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#4f46e5', marginTop: 8 }}></span>}
    </button>
  );
}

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
