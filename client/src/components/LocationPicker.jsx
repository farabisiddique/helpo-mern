import { useEffect, useRef } from 'react';
import { MapContainer, TileLayer, Marker, useMap } from 'react-leaflet';
import L from 'leaflet';
import PlaceAutocomplete from './PlaceAutocomplete';
import { reverseGeocode } from '../lib/geo';

// Same HTML-pin trick as HelperMap so we don't rely on Leaflet's default icons.
const pinIcon = L.divIcon({
  className: 'center-marker-wrap',
  html: '<div class="center-pin picker"></div>',
  iconSize: [24, 24],
  iconAnchor: [12, 12],
});

function Recenter({ lat, lng }) {
  const map = useMap();
  useEffect(() => {
    if (lat != null && lng != null) map.setView([lat, lng], Math.max(map.getZoom(), 13));
  }, [lat, lng, map]);
  return null;
}

/**
 * Profile location picker: type/geolocate to set a place, then fine-tune by
 * dragging the pin. Emits onChange({ label, lat, lng }) on every change.
 * Pass value = { location, lat, lng }.
 */
export default function LocationPicker({ value, onChange }) {
  const { location = '', lat = null, lng = null } = value || {};
  const draggingRef = useRef(false);

  function handleSelect({ label, lat: la, lng: ln }) {
    onChange({ location: label, lat: la, lng: ln });
  }

  async function onDragEnd(e) {
    const m = e.target.getLatLng();
    const la = Number(m.lat.toFixed(6));
    const ln = Number(m.lng.toFixed(6));
    // Re-label from the new pin position, but keep coordinates instantly.
    onChange({ location, lat: la, lng: ln });
    try {
      const place = await reverseGeocode(la, ln);
      if (place.label) onChange({ location: place.label, lat: la, lng: ln });
    } catch { /* label refresh is best-effort */ }
  }

  function clear() {
    onChange({ location: '', lat: null, lng: null });
  }

  const hasPin = lat != null && lng != null;

  return (
    <div>
      <PlaceAutocomplete label={location} onSelect={handleSelect} placeholder="e.g. Boston, MA" />
      <div className="form-text mb-2">
        Setting a location puts you on the “helpers near me” map. Drag the pin to fine-tune.
      </div>

      {hasPin ? (
        <>
          <div style={{ height: 240, border: '1px solid #ddd', borderRadius: 12, overflow: 'hidden' }}>
            <MapContainer
              center={[lat, lng]}
              zoom={13}
              scrollWheelZoom={false}
              style={{ height: '100%', width: '100%' }}
            >
              <TileLayer
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              />
              <Recenter lat={lat} lng={lng} />
              <Marker
                position={[lat, lng]}
                icon={pinIcon}
                draggable
                eventHandlers={{
                  dragstart: () => { draggingRef.current = true; },
                  dragend: (e) => { draggingRef.current = false; onDragEnd(e); },
                }}
              />
            </MapContainer>
          </div>
          <button type="button" className="btn btn-link btn-sm text-muted px-0 mt-1" onClick={clear}>
            Remove location
          </button>
        </>
      ) : (
        <div className="tiny text-muted">No location set — you won’t appear on the map yet.</div>
      )}
    </div>
  );
}
