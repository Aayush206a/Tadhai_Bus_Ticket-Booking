import React, { useEffect, useState, useCallback } from 'react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import Reveal from '../components/Reveal';

const STATUS_FILTERS = ['pending', 'verified', 'rejected', 'all'];

const AdminDashboard = () => {
  const { user } = useAuth();
  const [stats, setStats] = useState(null);
  const [users, setUsers] = useState([]);
  const [statusFilter, setStatusFilter] = useState('pending');
  const [roleFilter, setRoleFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actioningId, setActioningId] = useState(null);
  const [rejectTarget, setRejectTarget] = useState(null);
  const [rejectReason, setRejectReason] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = {};
      if (statusFilter !== 'all') params.status = statusFilter;
      if (roleFilter) params.role = roleFilter;

      const [statsRes, usersRes] = await Promise.all([
        api.get('/admin/stats'),
        api.get('/admin/users', { params }),
      ]);
      setStats(statsRes.data);
      setUsers(usersRes.data);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load admin data');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, roleFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleVerify = async (id) => {
    setActioningId(id);
    try {
      await api.patch(`/admin/users/${id}/verify`);
      await loadData();
    } catch (err) {
      setError(err.response?.data?.message || 'Action failed');
    } finally {
      setActioningId(null);
    }
  };

  const openReject = (u) => {
    setRejectTarget(u);
    setRejectReason('');
  };

  const submitReject = async () => {
    if (!rejectReason.trim()) return;
    setActioningId(rejectTarget._id);
    try {
      await api.patch(`/admin/users/${rejectTarget._id}/reject`, { notes: rejectReason.trim() });
      setRejectTarget(null);
      await loadData();
    } catch (err) {
      setError(err.response?.data?.message || 'Action failed');
    } finally {
      setActioningId(null);
    }
  };

  const handleReset = async (id) => {
    setActioningId(id);
    try {
      await api.patch(`/admin/users/${id}/reset`);
      await loadData();
    } catch (err) {
      setError(err.response?.data?.message || 'Action failed');
    } finally {
      setActioningId(null);
    }
  };

  return (
    <div style={{ background: 'var(--mist)', minHeight: '85vh' }}>
      <div
        style={{
          background: 'var(--midnight)',
          color: '#fff',
          padding: '2.25rem 0',
        }}
      >
        <div className="container">
          <span className="badge badge-marigold" style={{ marginBottom: '0.6rem' }}>Admin</span>
          <h1 style={{ fontSize: '1.9rem' }}>Trust &amp; verification</h1>
          <p style={{ color: '#b7bcda', marginTop: '0.4rem' }}>
            Signed in as {user.name}. Review accounts and confirm agencies are genuine before they go live.
          </p>
        </div>
      </div>

      <div className="container" style={{ padding: '2rem 1.5rem 3rem' }}>
        {/* Stats */}
        {stats && (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
              gap: '1rem',
              marginBottom: '2rem',
            }}
          >
            <StatCard label="Pending review" value={stats.pending} accent="marigold" />
            <StatCard label="Verified" value={stats.verified} accent="leaf" />
            <StatCard label="Rejected / spam" value={stats.rejected} accent="sindoor" />
            <StatCard label="Agencies" value={stats.agencies} accent="slate" />
            <StatCard label="Passengers" value={stats.passengers} accent="slate" />
            <StatCard label="Confirmed bookings" value={stats.totalBookings} accent="slate" />
          </div>
        )}

        {error && <div className="alert alert-error" style={{ marginBottom: '1.5rem' }}>{error}</div>}

        {/* Filters */}
        <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.25rem', flexWrap: 'wrap', alignItems: 'center' }}>
          {STATUS_FILTERS.map((s) => (
            <button
              key={s}
              onClick={() => setStatusFilter(s)}
              className={`btn btn-sm ${statusFilter === s ? 'btn-dark' : 'btn-outline'}`}
              style={{ textTransform: 'capitalize' }}
            >
              {s}
            </button>
          ))}
          <select className="input" style={{ width: 'auto', marginLeft: 'auto' }} value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)}>
            <option value="">All roles</option>
            <option value="agency">Agencies</option>
            <option value="passenger">Passengers</option>
          </select>
        </div>

        {/* User list */}
        {loading ? (
          <div style={{ display: 'grid', gap: '0.75rem' }}>
            {[1, 2, 3].map((i) => <div key={i} className="skeleton" style={{ height: '76px' }} />)}
          </div>
        ) : users.length === 0 ? (
          <div className="card card-pad" style={{ textAlign: 'center', color: 'var(--slate)' }}>
            No accounts match this filter.
          </div>
        ) : (
          <div style={{ display: 'grid', gap: '0.85rem' }}>
            {users.map((u) => (
              <div key={u._id} className="card card-pad" style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', alignItems: 'flex-start' }}>
                <div style={{ flex: '2 1 220px', minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                    <strong>{u.name}</strong>
                    <span className="badge badge-slate" style={{ textTransform: 'capitalize' }}>{u.role}</span>
                    <StatusBadge status={u.verificationStatus} />
                    {u.suspended && <span className="badge badge-sindoor">Suspended</span>}
                  </div>
                  {u.businessName && <div style={{ fontSize: '0.86rem', color: 'var(--slate)', marginTop: '0.2rem' }}>{u.businessName}</div>}
                  <div style={{ fontSize: '0.82rem', color: 'var(--slate)', marginTop: '0.3rem' }}>
                    {u.email} · {u.phone}
                  </div>
                  {u.licenseReference && (
                    <div className="mono" style={{ fontSize: '0.78rem', color: 'var(--slate)', marginTop: '0.2rem' }}>
                      License: {u.licenseReference}
                    </div>
                  )}
                  {u.verificationNotes && (
                    <div style={{ fontSize: '0.82rem', color: 'var(--sindoor)', marginTop: '0.35rem' }}>
                      Note: {u.verificationNotes}
                    </div>
                  )}
                </div>

                <div style={{ flex: '1 1 200px', minWidth: '180px' }}>
                  {u.riskSignals?.length > 0 ? (
                    <div>
                      <div style={{ fontSize: '0.72rem', textTransform: 'uppercase', letterSpacing: '0.03em', color: 'var(--slate)', marginBottom: '0.35rem' }}>
                        Risk signals
                      </div>
                      <div style={{ display: 'flex', gap: '0.3rem', flexWrap: 'wrap' }}>
                        {u.riskSignals.map((sig, i) => (
                          <span key={i} className="badge badge-sindoor">{sig}</span>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <span className="badge badge-leaf">No risk signals</span>
                  )}
                </div>

                <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                  {u.verificationStatus !== 'verified' && (
                    <button className="btn btn-sm btn-primary" disabled={actioningId === u._id} onClick={() => handleVerify(u._id)}>
                      Verify
                    </button>
                  )}
                  {u.verificationStatus !== 'rejected' && (
                    <button className="btn btn-sm btn-danger" disabled={actioningId === u._id} onClick={() => openReject(u)}>
                      Reject
                    </button>
                  )}
                  {u.verificationStatus !== 'pending' && (
                    <button className="btn btn-sm btn-outline" disabled={actioningId === u._id} onClick={() => handleReset(u._id)}>
                      Reset
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Reject modal */}
      {rejectTarget && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(22,26,61,0.55)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 200,
            padding: '1rem',
          }}
          onClick={() => setRejectTarget(null)}
        >
          <div className="card card-pad" style={{ width: '100%', maxWidth: '420px' }} onClick={(e) => e.stopPropagation()}>
            <h3 style={{ marginBottom: '0.5rem' }}>Reject {rejectTarget.name}</h3>
            <p style={{ color: 'var(--slate)', fontSize: '0.88rem', marginBottom: '1rem' }}>
              This suspends their login too. Give a reason — it's stored on the account.
            </p>
            <textarea
              className="input"
              rows={3}
              placeholder="e.g. Fake business registration, duplicate account…"
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              style={{ marginBottom: '1rem', resize: 'vertical' }}
            />
            <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'flex-end' }}>
              <button className="btn btn-ghost" onClick={() => setRejectTarget(null)}>Cancel</button>
              <button className="btn btn-danger" disabled={!rejectReason.trim() || actioningId === rejectTarget._id} onClick={submitReject}>
                Reject account
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const StatCard = ({ label, value, accent }) => (
  <Reveal className="card card-pad" style={{ borderTop: `3px solid var(--${accent === 'slate' ? 'line-strong' : accent})` }}>
    <div className="mono stat-number" style={{ fontSize: '1.7rem', fontWeight: 600 }}>{value ?? '—'}</div>
    <div style={{ fontSize: '0.8rem', color: 'var(--slate)', marginTop: '0.2rem' }}>{label}</div>
  </Reveal>
);

const StatusBadge = ({ status }) => {
  if (status === 'verified') return <span className="badge badge-leaf">Verified</span>;
  if (status === 'rejected') return <span className="badge badge-sindoor">Rejected</span>;
  return <span className="badge badge-marigold">Pending</span>;
};

export default AdminDashboard;
