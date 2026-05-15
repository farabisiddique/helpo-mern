import { useState } from 'react';

/**
 * Read-only star display. <Stars value={4.3} /> renders four full stars and one outline.
 * Half-star is rendered when fractional component >= 0.5 — keep it simple.
 */
export function Stars({ value = 0, size }) {
  const v = Math.max(0, Math.min(5, Number(value) || 0));
  const full = Math.floor(v);
  const hasHalf = v - full >= 0.5;
  const empty = 5 - full - (hasHalf ? 1 : 0);
  const sizeStyle = size ? { fontSize: size } : undefined;
  return (
    <span className="rating" style={sizeStyle} aria-label={`${v} out of 5 stars`}>
      {Array.from({ length: full }).map((_, i) => <i key={`f${i}`} className="bi bi-star-fill"></i>)}
      {hasHalf && <i className="bi bi-star-half"></i>}
      {Array.from({ length: empty }).map((_, i) => <i key={`e${i}`} className="bi bi-star"></i>)}
    </span>
  );
}

/**
 * Interactive 5-star input. Click to set; hover to preview.
 */
export function StarsInput({ value, onChange, size = '1.6rem' }) {
  const [hover, setHover] = useState(0);
  const display = hover || value || 0;
  return (
    <div className="rating" style={{ fontSize: size, cursor: 'pointer' }} onMouseLeave={() => setHover(0)}>
      {[1, 2, 3, 4, 5].map((n) => (
        <i
          key={n}
          className={`bi ${n <= display ? 'bi-star-fill' : 'bi-star'}`}
          onMouseEnter={() => setHover(n)}
          onClick={() => onChange(n)}
          role="button"
          aria-label={`${n} star${n === 1 ? '' : 's'}`}
        />
      ))}
    </div>
  );
}
