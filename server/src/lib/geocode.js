/**
 * Geocoding via OpenStreetMap Nominatim — free, keyless, works anywhere.
 *
 * We proxy Nominatim through our own server (rather than calling it from the
 * browser) for three reasons:
 *   1. Nominatim's usage policy requires an identifying User-Agent — a browser
 *      can't set one, our server can.
 *   2. We can cache results in memory, cutting repeat lookups (their policy
 *      asks callers to cache and stay under ~1 req/sec).
 *   3. No CORS surprises.
 *
 * Swapping to a keyed provider (Google/Mapbox) later means reimplementing the
 * two exported functions — nothing else in the app calls Nominatim directly.
 */

const BASE = process.env.NOMINATIM_URL || 'https://nominatim.openstreetmap.org';
// Nominatim asks for a real User-Agent identifying the app + a contact.
const USER_AGENT = process.env.NOMINATIM_USER_AGENT || 'HELPO/1.0 (helpo marketplace app)';

// Tiny in-memory LRU-ish cache. Keys are the request URL; values are parsed
// JSON. Bounded so a long-running process can't grow unbounded.
const CACHE_MAX = 500;
const cache = new Map();

function cacheGet(key) {
  if (!cache.has(key)) return null;
  const val = cache.get(key);
  // refresh recency
  cache.delete(key);
  cache.set(key, val);
  return val;
}
function cacheSet(key, val) {
  cache.set(key, val);
  if (cache.size > CACHE_MAX) {
    // evict oldest
    const first = cache.keys().next().value;
    cache.delete(first);
  }
}

async function nominatim(pathAndQuery) {
  const url = `${BASE}${pathAndQuery}`;
  const cached = cacheGet(url);
  if (cached) return cached;

  const resp = await fetch(url, {
    headers: {
      'User-Agent': USER_AGENT,
      'Accept': 'application/json',
      // A referer also satisfies their identification requirement.
      'Referer': process.env.CLIENT_ORIGIN || 'http://localhost:5173',
    },
  });
  if (!resp.ok) {
    const err = new Error('Geocoding service unavailable');
    err.status = 502;
    err.code = 'geocode_failed';
    throw err;
  }
  const data = await resp.json();
  cacheSet(url, data);
  return data;
}

// Normalise a Nominatim result into the compact shape the client needs.
function toPlace(r) {
  return {
    label: r.display_name,
    lat: Number(r.lat),
    lng: Number(r.lon),
    type: r.type,
  };
}

/**
 * Forward geocode: free text ("Boston") -> a list of candidate places.
 */
async function search(query, { limit = 6 } = {}) {
  const q = String(query || '').trim();
  if (!q) return [];
  const qs = new URLSearchParams({
    q,
    format: 'jsonv2',
    addressdetails: '0',
    limit: String(Math.min(Math.max(Number(limit) || 6, 1), 10)),
  });
  const results = await nominatim(`/search?${qs.toString()}`);
  return (Array.isArray(results) ? results : [])
    .map(toPlace)
    .filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lng));
}

/**
 * Reverse geocode: coordinates -> a single human-readable place label.
 * Used by the "Use my location" button so we can show the user where they are.
 */
async function reverse(lat, lng) {
  const la = Number(lat);
  const ln = Number(lng);
  if (!Number.isFinite(la) || !Number.isFinite(ln)) {
    const err = new Error('lat and lng must be numbers');
    err.status = 400;
    err.code = 'bad_coords';
    throw err;
  }
  const qs = new URLSearchParams({
    lat: String(la),
    lon: String(ln),
    format: 'jsonv2',
    zoom: '14', // city/suburb level — matches how coarse we store things
  });
  const r = await nominatim(`/reverse?${qs.toString()}`);
  if (!r || r.error) return { label: '', lat: la, lng: ln };
  return toPlace(r);
}

module.exports = { search, reverse };
