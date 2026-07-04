import { useEffect, useMemo } from 'react';
import { MapContainer, TileLayer, Marker, Circle, Popup, useMap } from 'react-leaflet';
import { Link } from 'react-router-dom';
import L from 'leaflet';
import { Stars } from './Stars';
import { formatDistance } from '../lib/geo';

// Build a marker as an HTML "pin" so we never depend on Leaflet's default PNG
// icons (which 404 under Vite's bundler). Shows the helper's avatar or initials.
function helperIcon(user, selected) {
  const initials =
    (user.name || '?').split(/\s+/).filter(Boolean).slice(0, 2).map((s) => s[0]?.toUpperCase()).join('') || '?';
  const inner = user.avatarUrl
    ? `<img src="${user.avatarUrl}" alt="" />`
    : `<span>${initials}</span>`;
  return L.divIcon({
    className: 'helper-marker-wrap',
    html: `<div class="helper-pin ${selected ? 'selected' : ''}">${inner}</div>`,
    iconSize: [44, 44],
    iconAnchor: [22, 44],
    popupAnchor: [0, -42],
  });
}

const centerIcon = L.divIcon({
  className: 'center-marker-wrap',
  html: '<div class="center-pin"></div>',
  iconSize: [24, 24],
  iconAnchor: [12, 12],
});

// Fit the view to the search circle whenever the centre or radius changes.
function FitToRadius({ center, radiusKm }) {
  const map = useMap();
  useEffect(() => {
    if (!center) return;
    const bounds = L.latLng(center.lat, center.lng).toBounds(radiusKm * 2000); // diameter (m)
    map.fitBounds(bounds, { padding: [24, 24] });
  }, [center?.lat, center?.lng, radiusKm, map]);
  return null;
}

export default function HelperMap({ center, radiusKm = 5, helpers = [], selectedId, onSelect }) {
  const c = center || { lat: 42.3601, lng: -71.0589 };
  const radiusM = radiusKm * 1000;

  // Stable initial view; FitToRadius handles subsequent recentering.
  const initial = useMemo(() => [c.lat, c.lng], []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <MapContainer
      center={initial}
      zoom={13}
      scrollWheelZoom
      style={{ height: '100%', width: '100%', borderRadius: 12 }}
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <FitToRadius center={c} radiusKm={radiusKm} />

      <Circle
        center={[c.lat, c.lng]}
        radius={radiusM}
        pathOptions={{ color: '#111', weight: 1, fillColor: '#111', fillOpacity: 0.06 }}
      />
      <Marker position={[c.lat, c.lng]} icon={centerIcon} zIndexOffset={1000} />

      {helpers
        .filter((h) => h.lat != null && h.lng != null)
        .map((h) => (
          <Marker
            key={h.id}
            position={[h.lat, h.lng]}
            icon={helperIcon(h, selectedId === h.id)}
            zIndexOffset={selectedId === h.id ? 900 : 0}
            eventHandlers={{ click: () => onSelect?.(h.id) }}
          >
            <Popup>
              <div style={{ minWidth: 160 }}>
                <div className="fw-bold">{h.name}</div>
                {h.designation && <div className="tiny text-muted">{h.designation}</div>}
                <div className="d-flex align-items-center gap-1 my-1">
                  <Stars value={h.avgRating} />
                  <span className="tiny text-muted">
                    {h.avgRating ? h.avgRating.toFixed(1) : '—'} ({h.reviewCount})
                  </span>
                </div>
                <div className="tiny text-muted mb-2">
                  <i className="bi bi-geo-alt"></i> {formatDistance(h.distanceMeters)} away
                </div>
                <Link to={`/users/${h.id}`} className="btn blackBtn btn-sm w-100">
                  View profile
                </Link>
              </div>
            </Popup>
          </Marker>
        ))}
    </MapContainer>
  );
}
