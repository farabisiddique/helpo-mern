import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../api/client';
import { Stars } from '../components/Stars';
import HelperMap from '../components/HelperMap';
import PlaceAutocomplete from '../components/PlaceAutocomplete';
import { DEFAULT_CENTER, RADIUS_OPTIONS, formatDistance } from '../lib/geo';

export default function NearbyHelpers() {
  const [params, setParams] = useSearchParams();

  // Centre comes from the URL (shareable) or falls back to the demo hub.
  const urlLat = parseFloat(params.get('lat'));
  const urlLng = parseFloat(params.get('lng'));
  const hasUrlCenter = Number.isFinite(urlLat) && Number.isFinite(urlLng);

  const [center, setCenter] = useState(hasUrlCenter ? { lat: urlLat, lng: urlLng } : DEFAULT_CENTER);
  const [label, setLabel] = useState(params.get('place') || (hasUrlCenter ? '' : 'Boston, MA'));
  const [radiusKm, setRadiusKm] = useState(() => {
    const r = parseFloat(params.get('radiusKm'));
    return RADIUS_OPTIONS.some((o) => o.km === r) ? r : 5;
  });

  const [helpers, setHelpers] = useState(null);
  const [error, setError] = useState(null);
  const [selectedId, setSelectedId] = useState(null);

  // Keep the URL in sync so a search is shareable/bookmarkable.
  useEffect(() => {
    const next = new URLSearchParams();
    next.set('lat', center.lat.toFixed(5));
    next.set('lng', center.lng.toFixed(5));
    next.set('radiusKm', String(radiusKm));
    if (label) next.set('place', label);
    setParams(next, { replace: true });
  }, [center.lat, center.lng, radiusKm, label]); // eslint-disable-line react-hooks/exhaustive-deps

  const load = useCallback(async () => {
    setHelpers(null);
    setError(null);
    setSelectedId(null);
    try {
      const data = await api(
        `/users/nearby?lat=${center.lat}&lng=${center.lng}&radiusKm=${radiusKm}`
      );
      setHelpers(data.helpers || []);
    } catch (err) {
      setError(err.message);
    }
  }, [center.lat, center.lng, radiusKm]);

  useEffect(() => { load(); }, [load]);

  function onPlace({ label: newLabel, lat, lng }) {
    setLabel(newLabel);
    setCenter({ lat, lng });
  }

  return (
    <div className="page-container">
      <div className="d-flex flex-column align-items-center mb-3">
        <h1 className="section-title fontInter mb-1">Helpers near you</h1>
        <p className="section-sub mb-0">
          Find available helpers on the map. Search a place or use your current location.
        </p>
      </div>

      {/* Search controls */}
      <div className="bg-white border rounded-3 p-3 mb-4">
        <div className="row g-2 align-items-end">
          <div className="col-lg-8">
            <label className="form-label small fw-semibold">Location</label>
            <PlaceAutocomplete label={label} onSelect={onPlace} placeholder="e.g. Boston, MA" size="lg" />
          </div>
          <div className="col-lg-4">
            <label className="form-label small fw-semibold">Radius</label>
            <select
              className="form-select form-select-lg"
              value={radiusKm}
              onChange={(e) => setRadiusKm(parseFloat(e.target.value))}
            >
              {RADIUS_OPTIONS.map((o) => (
                <option key={o.km} value={o.km}>Within {o.label}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {error && <div className="alert alert-danger">{error}</div>}

      <div className="row g-3">
        {/* List */}
        <div className="col-lg-5 order-2 order-lg-1">
          <div className="d-flex justify-content-between align-items-center mb-2">
            <h5 className="fw-bold mb-0">
              {helpers == null ? 'Searching…' : `${helpers.length} helper${helpers.length === 1 ? '' : 's'} within ${radiusKm} km`}
            </h5>
          </div>

          {helpers && helpers.length === 0 && (
            <div className="empty-card">
              <h3>No helpers here yet</h3>
              <p>Try a wider radius or a different location.</p>
            </div>
          )}

          <div className="d-flex flex-column gap-2" style={{ maxHeight: 560, overflowY: 'auto' }}>
            {(helpers || []).map((h) => (
              <NearbyCard
                key={h.id}
                helper={h}
                selected={selectedId === h.id}
                onHover={() => setSelectedId(h.id)}
              />
            ))}
          </div>
        </div>

        {/* Map */}
        <div className="col-lg-7 order-1 order-lg-2">
          <div style={{ height: 560, position: 'sticky', top: 90 }}>
            <HelperMap
              center={center}
              radiusKm={radiusKm}
              helpers={helpers || []}
              selectedId={selectedId}
              onSelect={setSelectedId}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

function NearbyCard({ helper, selected, onHover }) {
  const initials =
    (helper.name || '?').split(/\s+/).filter(Boolean).slice(0, 2).map((s) => s[0]?.toUpperCase()).join('') || '?';
  return (
    <Link
      to={`/users/${helper.id}`}
      className="order-card"
      onMouseEnter={onHover}
      style={selected ? { borderColor: '#111', boxShadow: '0 0 0 2px rgba(0,0,0,0.08)' } : undefined}
    >
      <div className="d-flex align-items-center gap-3">
        {helper.avatarUrl ? (
          <img src={helper.avatarUrl} alt={helper.name}
            style={{ width: 52, height: 52, borderRadius: '50%', objectFit: 'cover' }} />
        ) : (
          <div className="d-flex align-items-center justify-content-center"
            style={{
              width: 52, height: 52, borderRadius: '50%',
              background: 'linear-gradient(135deg, #4f46e5, #7c3aed)',
              color: '#fff', fontWeight: 700,
            }}>{initials}</div>
        )}
        <div className="flex-grow-1 min-w-0">
          <div className="fw-bold">{helper.name}</div>
          {helper.designation && <div className="small text-muted">{helper.designation}</div>}
          <div className="d-flex align-items-center gap-2 mt-1 small">
            <Stars value={helper.avgRating} />
            <span className="tiny text-muted">
              {helper.avgRating ? helper.avgRating.toFixed(1) : '—'} ({helper.reviewCount})
            </span>
          </div>
        </div>
        <div className="text-end">
          <div className="badge bg-dark">{formatDistance(helper.distanceMeters)}</div>
          {helper.helpedDone > 0 && (
            <div className="tiny text-muted mt-1">{helper.helpedDone} helped</div>
          )}
        </div>
      </div>
      {helper.skills?.length > 0 && (
        <div className="d-flex flex-wrap gap-1 mt-2">
          {helper.skills.slice(0, 4).map((s) => (
            <span key={s} className="badge bg-light text-dark border">{s}</span>
          ))}
        </div>
      )}
    </Link>
  );
}
