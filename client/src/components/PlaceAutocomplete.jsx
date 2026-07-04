import { useEffect, useRef, useState } from 'react';
import { geocodeSearch, reverseGeocode, getBrowserLocation } from '../lib/geo';

/**
 * A location text input with OpenStreetMap typeahead suggestions and an
 * optional "use my location" button. Calls onSelect({ label, lat, lng }) when
 * the user picks a suggestion or their current position.
 *
 * Controlled by `label` (the display text). Typing updates local state and
 * fetches suggestions (debounced); it does NOT emit onSelect until a concrete
 * place with coordinates is chosen.
 */
export default function PlaceAutocomplete({
  label = '',
  onSelect,
  placeholder = 'Search a city or address…',
  showMyLocation = true,
  size = '',
}) {
  const [text, setText] = useState(label);
  const [results, setResults] = useState([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState(null);
  const boxRef = useRef(null);
  const debounceRef = useRef(null);
  const skipNextSearch = useRef(false);

  useEffect(() => { setText(label); }, [label]);

  // Close the dropdown when clicking outside.
  useEffect(() => {
    function onDocClick(e) {
      if (boxRef.current && !boxRef.current.contains(e.target)) setOpen(false);
    }
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  useEffect(() => {
    if (skipNextSearch.current) { skipNextSearch.current = false; return; }
    if (debounceRef.current) clearTimeout(debounceRef.current);
    const q = text.trim();
    if (q.length < 2) { setResults([]); return; }
    debounceRef.current = setTimeout(async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await geocodeSearch(q);
        setResults(res);
        setOpen(true);
      } catch {
        setError('Location lookup failed. Try again.');
      } finally {
        setLoading(false);
      }
    }, 350);
    return () => clearTimeout(debounceRef.current);
  }, [text]);

  function choose(place) {
    skipNextSearch.current = true;
    setText(place.label);
    setResults([]);
    setOpen(false);
    onSelect?.({ label: place.label, lat: place.lat, lng: place.lng });
  }

  async function useMyLocation() {
    setError(null);
    setLocating(true);
    try {
      const { lat, lng } = await getBrowserLocation();
      let placeLabel = 'My current location';
      try {
        const place = await reverseGeocode(lat, lng);
        if (place.label) placeLabel = place.label;
      } catch { /* label is optional */ }
      choose({ label: placeLabel, lat, lng });
    } catch (err) {
      setError(err.message);
    } finally {
      setLocating(false);
    }
  }

  const inputCls = `form-control ${size === 'lg' ? 'form-control-lg' : ''}`;

  return (
    <div ref={boxRef} className="position-relative">
      <div className="d-flex gap-2">
        <div className="position-relative flex-grow-1">
          <input
            type="text"
            className={inputCls}
            placeholder={placeholder}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onFocus={() => results.length && setOpen(true)}
            autoComplete="off"
          />
          {loading && (
            <span className="spinner-border spinner-border-sm text-muted"
              style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)' }} />
          )}
          {open && results.length > 0 && (
            <ul className="list-group position-absolute w-100 shadow-sm"
              style={{ zIndex: 1050, maxHeight: 260, overflowY: 'auto', top: '100%' }}>
              {results.map((r, i) => (
                <li key={`${r.lat},${r.lng},${i}`}
                  className="list-group-item list-group-item-action"
                  style={{ cursor: 'pointer' }}
                  onMouseDown={(e) => { e.preventDefault(); choose(r); }}>
                  <i className="bi bi-geo-alt text-muted me-2"></i>
                  <span className="small">{r.label}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
        {showMyLocation && (
          <button type="button" className="btn btn-outline-dark" onClick={useMyLocation}
            disabled={locating} title="Use my current location" style={{ whiteSpace: 'nowrap' }}>
            <i className={`bi ${locating ? 'bi-arrow-repeat' : 'bi-crosshair'} me-1`}></i>
            {locating ? 'Locating…' : 'My location'}
          </button>
        )}
      </div>
      {error && <div className="tiny text-danger mt-1">{error}</div>}
    </div>
  );
}
