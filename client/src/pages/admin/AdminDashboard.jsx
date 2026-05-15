import { useEffect, useState } from 'react';
import { adminApi } from '../../admin/adminApi';

const ORDER_STATUSES = ['open', 'in_progress', 'completed', 'verified', 'cancelled'];
const BID_STATUSES   = ['pending', 'accepted', 'rejected', 'withdrawn'];

export default function AdminDashboard() {
  const [stats, setStats] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    adminApi('/stats').then(setStats).catch((e) => setError(e.message));
  }, []);

  if (error) return <div className="alert alert-danger">{error}</div>;
  if (!stats) return <p className="text-muted">Loading…</p>;

  return (
    <div>
      <header className="admin-page-header">
        <h1 className="admin-page-title">Dashboard</h1>
        <p className="admin-page-sub">Platform-wide health at a glance.</p>
      </header>

      <section className="admin-stat-grid">
        <StatCard label="Total users"      value={stats.users.total}              hint={`+${stats.users.newLast7Days} this week`} icon="people"        />
        <StatCard label="Total orders"     value={stats.orders.total}             icon="receipt"          />
        <StatCard label="Active bids"      value={stats.bids.byStatus.pending || 0} hint="pending"        icon="hand-thumbs-up"   />
        <StatCard label="Completed orders" value={(stats.orders.byStatus.completed || 0) + (stats.orders.byStatus.verified || 0)} hint={`${stats.orders.byStatus.verified || 0} verified`} icon="check2-circle" />
        <StatCard label="Avg rating"       value={stats.reviews.avgRating || '—'} hint={`from ${stats.reviews.total} reviews`} icon="star" />
        <StatCard label="Chat threads"     value={stats.chat.threads}             hint={`${stats.chat.messages} messages`} icon="chat-left-text" />
      </section>

      <div className="row g-4 mt-1">
        <div className="col-lg-6">
          <Card title="Orders by status">
            <Bars
              entries={ORDER_STATUSES.map((s) => ({ label: s.replace('_', ' '), value: stats.orders.byStatus[s] || 0 }))}
            />
          </Card>
        </div>
        <div className="col-lg-6">
          <Card title="Bids by status">
            <Bars
              entries={BID_STATUSES.map((s) => ({ label: s, value: stats.bids.byStatus[s] || 0 }))}
            />
          </Card>
        </div>
        <div className="col-lg-12">
          <Card title="Top categories by order volume">
            {stats.ordersByCategory.length === 0 ? (
              <p className="text-muted mb-0">No category data yet.</p>
            ) : (
              <Bars entries={stats.ordersByCategory.map((c) => ({ label: c.category || '(uncategorized)', value: c.count }))} />
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}

function StatCard({ label, value, hint, icon }) {
  return (
    <div className="admin-stat">
      <div className="admin-stat-icon"><i className={`bi bi-${icon}`}></i></div>
      <div className="admin-stat-body">
        <div className="admin-stat-label">{label}</div>
        <div className="admin-stat-value">{value}</div>
        {hint && <div className="admin-stat-hint">{hint}</div>}
      </div>
    </div>
  );
}

function Card({ title, children }) {
  return (
    <div className="admin-card">
      <h5 className="admin-card-title">{title}</h5>
      {children}
    </div>
  );
}

function Bars({ entries }) {
  const max = Math.max(1, ...entries.map((e) => e.value));
  return (
    <div className="admin-bars">
      {entries.map((e) => (
        <div key={e.label} className="admin-bar-row">
          <div className="admin-bar-label">{e.label}</div>
          <div className="admin-bar-track">
            <div className="admin-bar-fill" style={{ width: `${(e.value / max) * 100}%` }} />
          </div>
          <div className="admin-bar-value">{e.value}</div>
        </div>
      ))}
    </div>
  );
}
