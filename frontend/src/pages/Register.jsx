import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import api from '../services/api';
import Reveal from '../components/Reveal';

const Register = () => {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    phone: '',
    password: '',
    confirmPassword: '',
    role: 'passenger',
    businessName: '',
    licenseReference: '',
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [registered, setRegistered] = useState(null); // { role }

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (formData.password !== formData.confirmPassword) {
      setError('Passwords do not match');
      return;
    }
    if (formData.password.length < 6) {
      setError('Password must be at least 6 characters');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const payload = {
        name: formData.name,
        email: formData.email,
        phone: formData.phone,
        password: formData.password,
        role: formData.role,
      };
      if (formData.role === 'agency') {
        payload.businessName = formData.businessName;
        payload.licenseReference = formData.licenseReference;
      }
      const response = await api.post('/auth/register', payload);
      const { token, user } = response.data;
      login(token);
      setRegistered(user);
    } catch (err) {
      setError(err.response?.data?.message || 'Registration failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  if (registered) {
    return (
      <div style={pageWrap}>
        <div className="card fade-in-up" style={{ position: 'relative', width: '100%', maxWidth: '460px', padding: '2.5rem', textAlign: 'center' }}>
          <div
            style={{
              width: '56px',
              height: '56px',
              borderRadius: '50%',
              background: 'var(--marigold-light)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '1.6rem',
              margin: '0 auto 1.1rem',
            }}
          >
            ⏳
          </div>
          <h2 style={{ marginBottom: '0.5rem' }}>Account created</h2>
          <p style={{ color: 'var(--slate)', fontSize: '0.92rem', lineHeight: 1.6 }}>
            {registered.role === 'agency'
              ? 'Your agency account is pending review. An admin verifies every travel agency before its schedules go live to passengers — this usually takes a short while.'
              : 'Your account is pending a quick verification check by our team. You can browse and book right away in the meantime.'}
          </p>
          <span className="badge badge-marigold" style={{ margin: '0.75rem 0 1.5rem' }}>Verification pending</span>
          <button
            className="btn btn-primary btn-block"
            onClick={() => navigate(registered.role === 'agency' ? '/agency' : '/passenger')}
          >
            Continue to dashboard
          </button>
        </div>
      </div>
    );
  }

  return (
    <div style={pageWrap}>
      <div className="card fade-in-up" style={{ position: 'relative', width: '100%', maxWidth: '520px', padding: '2.25rem' }}>
        <div style={{ textAlign: 'center', marginBottom: '1.75rem' }}>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: '48px',
              height: '48px',
              borderRadius: '13px',
              background: 'var(--midnight)',
              fontSize: '1.4rem',
            }}
          >
            🚌
          </span>
          <h2 style={{ margin: '0.9rem 0 0.25rem' }}>Create your account</h2>
          <p style={{ color: 'var(--slate)', margin: 0, fontSize: '0.9rem' }}>Join Tadhai and travel Nepal easier</p>
        </div>

        {error && <div className="alert alert-error" style={{ marginBottom: '1.25rem' }}>{error}</div>}

        <form onSubmit={handleSubmit}>
          <div className="field">
            <label className="label">I am a</label>
            <div style={{ display: 'flex', gap: '0.75rem' }}>
              {['passenger', 'agency'].map((r) => (
                <label
                  key={r}
                  style={{
                    flex: 1,
                    padding: '0.7rem',
                    border: `2px solid ${formData.role === r ? 'var(--midnight)' : 'var(--line-strong)'}`,
                    borderRadius: 'var(--radius-sm)',
                    cursor: 'pointer',
                    textAlign: 'center',
                    background: formData.role === r ? 'var(--mist)' : 'var(--paper)',
                    fontWeight: formData.role === r ? 600 : 500,
                    fontSize: '0.9rem',
                    color: formData.role === r ? 'var(--midnight)' : 'var(--slate)',
                    transition: 'all 0.15s',
                  }}
                >
                  <input
                    type="radio"
                    name="role"
                    value={r}
                    checked={formData.role === r}
                    onChange={handleChange}
                    style={{ display: 'none' }}
                  />
                  {r === 'passenger' ? '🧳 Passenger' : '🏢 Travel agency'}
                </label>
              ))}
            </div>
          </div>

          <div className="field">
            <label className="label">Full name</label>
            <input type="text" name="name" className="input" value={formData.name} onChange={handleChange} required placeholder="John Doe" />
          </div>

          {formData.role === 'agency' && (
            <>
              <div className="field">
                <label className="label">Business name</label>
                <input
                  type="text"
                  name="businessName"
                  className="input"
                  value={formData.businessName}
                  onChange={handleChange}
                  required
                  placeholder="My Travel Agency Pvt. Ltd."
                />
              </div>
              <div className="field">
                <label className="label">Registration / license number <span style={{ color: 'var(--slate-light)', fontWeight: 400 }}>(optional, speeds up review)</span></label>
                <input
                  type="text"
                  name="licenseReference"
                  className="input"
                  value={formData.licenseReference}
                  onChange={handleChange}
                  placeholder="e.g. company registration no."
                />
              </div>
            </>
          )}

          <div className="field">
            <label className="label">Email address</label>
            <input type="email" name="email" className="input" value={formData.email} onChange={handleChange} required placeholder="you@example.com" />
          </div>

          <div className="field">
            <label className="label">Phone number</label>
            <input type="tel" name="phone" className="input" value={formData.phone} onChange={handleChange} required placeholder="+977-98XXXXXXXX" />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
            <div className="field">
              <label className="label">Password</label>
              <input type="password" name="password" className="input" value={formData.password} onChange={handleChange} required placeholder="Min 6 chars" />
            </div>
            <div className="field">
              <label className="label">Confirm password</label>
              <input type="password" name="confirmPassword" className="input" value={formData.confirmPassword} onChange={handleChange} required placeholder="Repeat password" />
            </div>
          </div>

          <button type="submit" disabled={loading} className="btn btn-primary btn-block">
            {loading ? 'Creating account…' : 'Create account'}
          </button>
        </form>

        <p style={{ textAlign: 'center', marginTop: '1.5rem', color: 'var(--slate)', fontSize: '0.9rem' }}>
          Already have an account?{' '}
          <Link to="/login" style={{ color: 'var(--midnight-2)', fontWeight: 600 }}>Sign in</Link>
        </p>
      </div>
    </div>
  );
};

const pageWrap = {
  minHeight: '92vh',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  padding: '2.5rem 1.5rem',
  background: 'var(--midnight)',
  position: 'relative',
  overflow: 'hidden',
};

export default Register;
