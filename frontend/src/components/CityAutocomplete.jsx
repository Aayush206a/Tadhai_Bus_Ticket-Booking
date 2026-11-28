import React, { useEffect, useRef, useState } from 'react';
import api from '../services/api';

/**
 * A text input backed by /api/public/cities/suggest — the endpoint that
 * runs Levenshtein distance against every known city. Exact/prefix matches
 * show as plain suggestions; typo-corrected ones are visibly flagged with
 * how many character edits away they are, so the fuzzy-matching algorithm
 * is something the person can actually see working, not just a silent
 * backend behavior.
 */
const CityAutocomplete = ({ value, onChange, placeholder, label, dark = false }) => {
  const [suggestions, setSuggestions] = useState([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const containerRef = useRef(null);
  const debounceRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleInput = (val) => {
    onChange(val);
    clearTimeout(debounceRef.current);

    if (!val || val.trim().length === 0) {
      setSuggestions([]);
      setOpen(false);
      return;
    }

    debounceRef.current = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await api.get('/public/cities/suggest', { params: { q: val.trim() } });
        setSuggestions(res.data);
        setOpen(res.data.length > 0);
      } catch {
        setSuggestions([]);
      } finally {
        setLoading(false);
      }
    }, 200);
  };

  const pick = (city) => {
    onChange(city);
    setOpen(false);
  };

  return (
    <div ref={containerRef} style={{ position: 'relative' }}>
      {label && (
        <label className="label" style={dark ? { color: '#c3c7e0' } : undefined}>
          {label}
        </label>
      )}
      <input
        className="input"
        placeholder={placeholder}
        value={value}
        onChange={(e) => handleInput(e.target.value)}
        onFocus={() => suggestions.length > 0 && setOpen(true)}
        autoComplete="off"
      />
      {open && (
        <div className="autocomplete-panel">
          {loading ? (
            <div className="autocomplete-item" style={{ color: 'var(--slate)' }}>Searching…</div>
          ) : (
            suggestions.map((s) => (
              <div key={s.city} className="autocomplete-item" onClick={() => pick(s.city)}>
                <span>{s.city}</span>
                {s.distance === 0 ? (
                  <span className="badge badge-leaf" style={{ fontSize: '0.62rem' }}>Exact</span>
                ) : (
                  <span className="badge badge-marigold" style={{ fontSize: '0.62rem' }}>
                    {s.distance} edit{s.distance > 1 ? 's' : ''} away
                  </span>
                )}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};

export default CityAutocomplete;
