import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import CityAutocomplete from '../components/CityAutocomplete';

const Home = () => {
  const { isAuthenticated, user } = useAuth();
  const navigate = useNavigate();
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  const dashboardLink =
    user?.role === 'admin' ? '/admin' : user?.role === 'agency' ? '/agency' : '/passenger';

  const handleSearch = (e) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (from.trim()) params.set('from', from.trim());
    if (to.trim()) params.set('to', to.trim());
    if (isAuthenticated && user.role === 'passenger') {
      navigate(`/passenger?${params.toString()}`);
    } else {
      navigate(`/login?next=/passenger&${params.toString()}`);
    }
  };

  return (
    <div>
      {/* Hero */}
      <section style={{ background: 'var(--midnight)', color: '#fff' }}>
        <div className="container" style={{ padding: '4.5rem 1.5rem 3.5rem' }}>
          <span className="badge badge-marigold" style={{ marginBottom: '1.25rem' }}>
            Nepal's highways, one ticket at a time
          </span>
          <h1
            style={{
              fontFamily: 'var(--font-display)',
              fontWeight: 700,
              fontSize: 'clamp(2.1rem, 5vw, 3.2rem)',
              margin: '0 0 1rem',
              maxWidth: '640px',
              letterSpacing: '-0.02em',
            }}
          >
            Book your seat before the bus does.
          </h1>
          <p style={{ fontSize: '1.05rem', color: '#c3c7e0', maxWidth: '480px', margin: '0 0 2.25rem' }}>
            Search live schedules from verified agencies, pick your seat on a real map, and carry your ticket on your phone.
          </p>

          {/* Search card */}
          <form
            onSubmit={handleSearch}
            className="card"
            style={{
              maxWidth: '640px',
              padding: '1rem',
              display: 'flex',
              gap: '0.6rem',
              flexWrap: 'wrap',
              textAlign: 'left',
              background: 'var(--paper)',
            }}
          >
            <div style={{ flex: '1 1 180px' }}>
              <label className="label">From</label>
              <CityAutocomplete placeholder="e.g. Kathmandu" value={from} onChange={setFrom} />
            </div>
            <div style={{ flex: '1 1 180px' }}>
              <label className="label">To</label>
              <CityAutocomplete placeholder="e.g. Pokhara" value={to} onChange={setTo} />
            </div>
            <div style={{ display: 'flex', alignItems: 'flex-end' }}>
              <button type="submit" className="btn btn-primary" style={{ height: '44px' }}>
                Search buses
              </button>
            </div>
          </form>

          <div style={{ marginTop: '1.75rem' }}>
            {isAuthenticated ? (
              <Link to={dashboardLink} className="btn btn-outline" style={{ color: '#fff', borderColor: 'rgba(255,255,255,0.3)' }}>
                Go to your dashboard →
              </Link>
            ) : (
              <span style={{ color: '#9096b8', fontSize: '0.9rem' }}>
                New here? <Link to="/register" style={{ color: 'var(--marigold)', fontWeight: 600 }}>Create a free account</Link>
              </span>
            )}
          </div>
        </div>
      </section>

      {/* Feature grid */}
      <section className="container" style={{ padding: '3.5rem 1.5rem' }}>
        <h2 style={{ fontSize: '1.5rem', textAlign: 'center', marginBottom: '0.5rem', fontFamily: 'var(--font-display)' }}>
          Everything a paper ticket does — minus the queue
        </h2>
        <p style={{ textAlign: 'center', color: 'var(--slate)', maxWidth: '460px', margin: '0 auto 2.5rem' }}>
          Four steps between you and a confirmed seat.
        </p>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))',
            gap: '1.25rem',
          }}
        >
          {features.map((f, i) => (
            <div key={i} className="card card-pad">
              <div
                style={{
                  width: '40px',
                  height: '40px',
                  borderRadius: '10px',
                  background: 'var(--marigold-light)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '1.2rem',
                  marginBottom: '0.9rem',
                }}
              >
                {f.icon}
              </div>
              <h3 style={{ fontSize: '1rem', marginBottom: '0.4rem' }}>{f.title}</h3>
              <p style={{ margin: 0, color: 'var(--slate)', fontSize: '0.88rem' }}>{f.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Algorithm note — plain, no demo widget */}
      <section style={{ background: 'var(--paper)', borderTop: '1px solid var(--line)', borderBottom: '1px solid var(--line)' }}>
        <div className="container" style={{ padding: '3rem 1.5rem', maxWidth: '760px' }}>
          <h2 style={{ fontSize: '1.3rem', marginBottom: '0.75rem', fontFamily: 'var(--font-display)' }}>
            Search that forgives typos
          </h2>
          <p style={{ color: 'var(--slate)', lineHeight: 1.7 }}>
            City search runs on Levenshtein edit-distance — the same algorithm behind spell-checkers and{' '}
            <span className="mono">git diff</span>. Type "Katmandu" instead of "Kathmandu" and it still finds
            your route. When no direct bus connects two cities, an A* search across every agency's routes checks
            whether a multi-transfer journey exists instead.
          </p>
        </div>
      </section>

      {/* Trust strip */}
      <section style={{ background: 'var(--mist)' }}>
        <div className="container" style={{ padding: '2.5rem 1.5rem', display: 'flex', gap: '2.5rem', flexWrap: 'wrap', justifyContent: 'center' }}>
          <TrustPoint icon="🛡️" text="Every agency manually verified by our admin team" />
          <TrustPoint icon="💺" text="Real-time seat maps, no double-booking" />
          <TrustPoint icon="🔎" text="Typo-tolerant search finds your city either way" />
        </div>
      </section>
    </div>
  );
};

const TrustPoint = ({ icon, text }) => (
  <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', maxWidth: '260px' }}>
    <span style={{ fontSize: '1.2rem' }}>{icon}</span>
    <span style={{ fontSize: '0.86rem', color: 'var(--slate)' }}>{text}</span>
  </div>
);

const features = [
  { icon: '🔍', title: 'Search routes', desc: 'Find buses between any two locations across Nepal — typos included.' },
  { icon: '💺', title: 'Choose your seat', desc: 'Pick your preferred seat from an interactive, live seat map.' },
  { icon: '⚡', title: 'Instant booking', desc: 'Confirm your ticket in seconds, no counter, no queue.' },
  { icon: '📋', title: 'Manage bookings', desc: 'View, track and cancel your bookings anytime, anywhere.' },
];

export default Home;
