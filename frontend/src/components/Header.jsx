import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { APP_VERSION } from '../version';

const Header = () => {
  const { user, logout, isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const dashboardLink =
    user?.role === 'admin' ? '/admin' : user?.role === 'agency' ? '/agency' : '/passenger';

  return (
    <header
      style={{
        background: 'var(--midnight)',
        color: '#fff',
        position: 'sticky',
        top: 0,
        zIndex: 100,
        borderBottom: '1px solid rgba(255,255,255,0.08)',
      }}
    >
      <div
        className="container"
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          height: '66px',
        }}
      >
        <Link
          to="/"
          style={{
            color: '#fff',
            display: 'flex',
            alignItems: 'center',
            gap: '0.55rem',
            fontFamily: 'var(--font-display)',
            fontWeight: 700,
            fontSize: '1.25rem',
            letterSpacing: '-0.01em',
          }}
        >
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: '32px',
              height: '32px',
              borderRadius: '9px',
              background: 'var(--marigold)',
              fontSize: '1.05rem',
            }}
          >
            🚌
          </span>
          Tadhai
          <span
            className="mono"
            title={`v${APP_VERSION.number} — codename ${APP_VERSION.codename}`}
            style={{
              fontSize: '0.62rem',
              fontWeight: 500,
              color: '#8b90a3',
            }}
          >
            v{APP_VERSION.number}
          </span>
        </Link>

        {/* Desktop nav */}
        <nav
          className="header-nav-desktop"
          style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}
        >
          {!isAuthenticated ? (
            <>
              <Link to="/login" className="btn btn-ghost" style={{ color: '#cfd3e6' }}>
                Sign in
              </Link>
              <Link to="/register" className="btn btn-primary">
                Get started
              </Link>
            </>
          ) : (
            <>
              <Link to={dashboardLink} className="btn btn-ghost" style={{ color: '#cfd3e6' }}>
                Dashboard
              </Link>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.6rem',
                  padding: '0.3rem 0.8rem 0.3rem 0.3rem',
                  background: 'rgba(255,255,255,0.06)',
                  borderRadius: '999px',
                }}
              >
                <span
                  style={{
                    width: '28px',
                    height: '28px',
                    borderRadius: '50%',
                    background: 'var(--marigold)',
                    color: 'var(--midnight)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontWeight: 700,
                    fontSize: '0.8rem',
                    fontFamily: 'var(--font-display)',
                  }}
                >
                  {user.name?.[0]?.toUpperCase() || '?'}
                </span>
                <span style={{ fontSize: '0.85rem', color: '#e4e6f2' }}>
                  {user.name}
                  <span style={{ color: '#9096b8', marginLeft: '0.3rem', textTransform: 'capitalize' }}>
                    ({user.role})
                  </span>
                </span>
              </div>
              <button onClick={handleLogout} className="btn btn-outline btn-sm" style={{ borderColor: 'rgba(255,255,255,0.25)', color: '#fff' }}>
                Log out
              </button>
            </>
          )}
        </nav>

        {/* Mobile toggle */}
        <button
          className="header-nav-toggle"
          onClick={() => setMenuOpen(m => !m)}
          aria-label="Toggle menu"
          style={{
            display: 'none',
            background: 'transparent',
            border: 'none',
            color: '#fff',
            fontSize: '1.4rem',
            cursor: 'pointer',
          }}
        >
          {menuOpen ? '✕' : '☰'}
        </button>
      </div>

      {/* Mobile menu */}
      {menuOpen && (
        <div
          className="header-nav-mobile"
          style={{
            display: 'none',
            flexDirection: 'column',
            gap: '0.5rem',
            padding: '0 1.5rem 1.25rem',
          }}
        >
          {!isAuthenticated ? (
            <>
              <Link to="/login" className="btn btn-outline btn-block" style={{ color: '#fff', borderColor: 'rgba(255,255,255,0.25)' }} onClick={() => setMenuOpen(false)}>
                Sign in
              </Link>
              <Link to="/register" className="btn btn-primary btn-block" onClick={() => setMenuOpen(false)}>
                Get started
              </Link>
            </>
          ) : (
            <>
              <Link to={dashboardLink} className="btn btn-outline btn-block" style={{ color: '#fff', borderColor: 'rgba(255,255,255,0.25)' }} onClick={() => setMenuOpen(false)}>
                Dashboard ({user.name})
              </Link>
              <button onClick={handleLogout} className="btn btn-danger btn-block">
                Log out
              </button>
            </>
          )}
        </div>
      )}

      <style>{`
        @media (max-width: 720px) {
          .header-nav-desktop { display: none !important; }
          .header-nav-toggle { display: block !important; }
          .header-nav-mobile { display: flex !important; }
        }
      `}</style>
    </header>
  );
};

export default Header;
