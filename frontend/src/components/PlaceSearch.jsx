import React, { useEffect, useRef, useState } from 'react';

/**
 * Free-text place search that geocodes as you type, using OpenStreetMap's
 * Nominatim API (no API key required). Picking a result gives back a name
 * plus real lat/lng coordinates — this is what lets an agency "search a
 * destination and set it" the way you would in Google Maps, and it's what
 * feeds the map + the A* route graph with real coordinates.
 *
 * Nominatim's usage policy caps this at ~1 request/second and asks for a
 * descriptive User-Agent on server-side use; for a low-traffic app calling
 * it client-side like this it's fine, but a production deployment with
 * real traffic should self-host Nominatim or move to a paid geocoder.
 */
const PlaceSearch = ({ label, placeholder, value, onSelect, biasCountry = 'np' }) => {
  const [query, setQuery] = useState(value?.label || '');
  const [results, setResults] = useState([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const containerRef = useRef(null);
  const debounceRef = useRef(null);

  useEffect(() => {
    setQuery(value?.label || '');
  }, [value?.label]);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleInput = (val) => {
    setQuery(val);
    clearTimeout(debounceRef.current);

    if (!val || val.trim().length < 3) {
      setResults([]);
      setOpen(false);
      return;
    }

    debounceRef.current = setTimeout(async () => {
      setLoading(true);
      try {
        const params = new URLSearchParams({
          q: val.trim(),
          format: 'json',
          limit: '6',
          addressdetails: '1',
          ...(biasCountry ? { countrycodes: biasCountry } : {}),
        });
        const res = await fetch(`https://nominatim.openstreetmap.org/search?${params.toString()}`, {
          headers: { Accept: 'application/json' },
        });
        const data = await res.json();
        setResults(data);
        setOpen(data.length > 0);
      } catch {
        setResults([]);
      } finally {
        setLoading(false);
      }
    }, 450); // Nominatim asks for ~1 req/sec — debounce generously
  };

  const pick = (place) => {
    const label = place.display_name.split(',').slice(0, 2).join(',').trim();
    setQuery(label);
    setOpen(false);
    onSelect({
      label,
      fullLabel: place.display_name,
      lat: parseFloat(place.lat),
      lng: parseFloat(place.lon),
    });
  };

  return (
    <div ref={containerRef} style={{ position: 'relative' }}>
      {label && <label className="label">{label}</label>}
      <input
        className="input"
        placeholder={placeholder || 'Search a place…'}
        value={query}
        onChange={(e) => handleInput(e.target.value)}
        onFocus={() => results.length > 0 && setOpen(true)}
        autoComplete="off"
      />
      {open && (
        <div className="autocomplete-panel">
          {loading ? (
            <div className="autocomplete-item" style={{ color: 'var(--slate)' }}>Searching…</div>
          ) : (
            results.map((r) => (
              <div key={r.place_id} className="autocomplete-item" onClick={() => pick(r)} style={{ flexDirection: 'column', alignItems: 'flex-start', gap: '0.1rem' }}>
                <span style={{ fontWeight: 600 }}>{r.display_name.split(',')[0]}</span>
                <span style={{ fontSize: '0.75rem', color: 'var(--slate-light)' }}>{r.display_name}</span>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};

export default PlaceSearch;
