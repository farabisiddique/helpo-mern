import { api } from '../api/client';

// Default map centre when we have nothing else — downtown Boston (the demo hub).
export const DEFAULT_CENTER = { lat: 42.3601, lng: -71.0589 };

export const RADIUS_OPTIONS = [
  { km: 2,  label: '2 km' },
  { km: 5,  label: '5 km' },
  { km: 10, label: '10 km' },
  { km: 25, label: '25 km' },
];

/** Forward geocode a free-text place via our server proxy. Returns [{label,lat,lng}]. */
export async function geocodeSearch(q) {
  const query = String(q || '').trim();
  if (query.length < 2) return [];
  const data = await api(`/geo/search?q=${encodeURIComponent(query)}`, { auth: false });
  return data.results || [];
}

/** Reverse geocode coordinates to a place label via our server proxy. */
export async function reverseGeocode(lat, lng) {
  const data = await api(`/geo/reverse?lat=${lat}&lng=${lng}`, { auth: false });
  return data.place || { label: '', lat, lng };
}

/**
 * Ask the browser for the user's current position. Resolves to {lat,lng} or
 * rejects with a friendly message. Requires HTTPS (or localhost) + user consent.
 */
export function getBrowserLocation({ timeout = 10000 } = {}) {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) {
      reject(new Error('Your browser does not support location access.'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      (err) => {
        const msg =
          err.code === err.PERMISSION_DENIED
            ? 'Location permission denied. Allow it or type a place instead.'
            : 'Could not determine your location. Try typing a place instead.';
        reject(new Error(msg));
      },
      { enableHighAccuracy: true, timeout, maximumAge: 60000 }
    );
  });
}

/** Human-readable distance from metres. */
export function formatDistance(meters) {
  if (meters == null || !Number.isFinite(meters)) return '';
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(meters < 10000 ? 1 : 0)} km`;
}
