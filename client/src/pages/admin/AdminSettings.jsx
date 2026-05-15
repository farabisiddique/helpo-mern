import { useEffect, useState } from 'react';
import { adminApi } from '../../admin/adminApi';

export default function AdminSettings() {
  const [data, setData] = useState(null);
  const [form, setForm] = useState({ platformFeePercent: '', minWithdrawalAmount: '' });
  const [error, setError] = useState(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    adminApi('/settings').then((d) => {
      setData(d);
      setForm({
        platformFeePercent: d.settings.platformFeePercent ?? d.defaults.platformFeePercent,
        minWithdrawalAmount: d.settings.minWithdrawalAmount ?? d.defaults.minWithdrawalAmount,
      });
    }).catch((e) => setError(e.message));
  }, []);

  async function save(e) {
    e.preventDefault();
    setError(null);
    setSaved(false);
    setBusy(true);
    try {
      const res = await adminApi('/settings', {
        method: 'PATCH',
        body: {
          platformFeePercent: Number(form.platformFeePercent),
          minWithdrawalAmount: Number(form.minWithdrawalAmount),
        },
      });
      setData((prev) => ({ ...prev, settings: res.settings }));
      setSaved(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (!data) return <p className="text-muted">Loading…</p>;

  return (
    <div>
      <header className="admin-page-header">
        <h1 className="admin-page-title">Settings</h1>
        <p className="admin-page-sub">Platform-wide configuration. Saved values override the env defaults.</p>
      </header>

      <div className="admin-card" style={{ maxWidth: 640 }}>
        <form onSubmit={save}>
          <div className="mb-3">
            <label className="form-label fw-semibold">Platform fee — % of agreed commission</label>
            <div className="input-group">
              <input
                type="number"
                step="0.01"
                min="0"
                max="100"
                className="form-control"
                value={form.platformFeePercent}
                onChange={(e) => setForm({ ...form, platformFeePercent: e.target.value })}
                required
              />
              <span className="input-group-text">%</span>
            </div>
            <div className="tiny text-muted mt-1">
              The cut HELPO takes from every verified order's commission. Built-in default: {data.defaults.platformFeePercent}%.
            </div>
          </div>

          <div className="mb-3">
            <label className="form-label fw-semibold">Minimum withdrawal amount</label>
            <div className="input-group">
              <span className="input-group-text">$</span>
              <input
                type="number"
                step="0.01"
                min="0"
                className="form-control"
                value={form.minWithdrawalAmount}
                onChange={(e) => setForm({ ...form, minWithdrawalAmount: e.target.value })}
                required
              />
            </div>
            <div className="tiny text-muted mt-1">
              Helpers must have at least this balance before initiating a payout. Built-in default: ${data.defaults.minWithdrawalAmount}.
            </div>
          </div>

          {error && <div className="alert alert-danger py-2">{error}</div>}
          {saved && <div className="alert alert-success py-2">Settings saved.</div>}

          <button type="submit" disabled={busy} className="btn blackBtn">
            {busy ? 'Saving…' : 'Save settings'}
          </button>
        </form>
      </div>

      <p className="text-muted small mt-3">
        Note: the wallet &amp; escrow system isn't built yet. These values are stored and will be applied automatically once payouts go live.
      </p>
    </div>
  );
}
