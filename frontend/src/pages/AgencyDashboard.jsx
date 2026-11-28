import React, { useState, useEffect, useCallback } from 'react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import Reveal from '../components/Reveal';
import PlaceSearch from '../components/PlaceSearch';
import MapView from '../components/MapView';

const BUS_TYPES = ['Non-AC', 'AC', 'Deluxe', 'Sleeper', 'Tourist'];
const AMENITY_OPTIONS = ['WiFi', 'Charging Port', 'Water Bottle', 'Blanket', 'Washroom', 'TV/Entertainment', 'Reclining Seats', 'AC'];

const AgencyDashboard = () => {
  const { user } = useAuth();
  const [buses, setBuses] = useState([]);
  const [routes, setRoutes] = useState([]);
  const [schedules, setSchedules] = useState([]);
  const [activeTab, setActiveTab] = useState('buses');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Bookings state
  const [selectedScheduleId, setSelectedScheduleId] = useState('');
  const [scheduleBookings, setScheduleBookings] = useState([]);
  const [bookingsLoading, setBookingsLoading] = useState(false);
  // Walk-in (in-person) booking form
  const [walkInOpen, setWalkInOpen] = useState(false);
  const [walkInSeats, setWalkInSeats] = useState([]);
  const [walkInForm, setWalkInForm] = useState({ customerName: '', customerPhone: '', paymentStatus: 'unpaid', notes: '' });
  const [walkInSaving, setWalkInSaving] = useState(false);

  // Delete reason modal
  const [deleteModal, setDeleteModal] = useState({ open: false, scheduleId: null, reason: '' });

  // Full edit schedule modal
  const [editModal, setEditModal] = useState({
    open: false, schedule: null,
    busId: '', routeId: '',
    departureTime: '', arrivalTime: '',
    pricePerSeat: '', status: 'active'
  });

  // Form states
  const [busForm, setBusForm] = useState({ busNumber: '', totalSeats: '', busType: 'Non-AC', amenities: [] });
  const [profile, setProfile] = useState(null);
  const [profileForm, setProfileForm] = useState({ businessName: '', description: '', establishedYear: '', phone: '' });
  const [profileSaving, setProfileSaving] = useState(false);
  const [routeForm, setRouteForm] = useState({
    startLocation: '', endLocation: '', intermediateStops: '', distanceKm: '', durationHours: '',
    startLat: null, startLng: null, endLat: null, endLng: null,
  });
  const [scheduleForm, setScheduleForm] = useState({
    busId: '', routeId: '', departureTime: '', arrivalTime: '', pricePerSeat: ''
  });

  const showMessage = (type, msg) => {
    if (type === 'success') { setSuccess(msg); setError(''); }
    else { setError(msg); setSuccess(''); }
    setTimeout(() => { setSuccess(''); setError(''); }, 4000);
  };

  const fetchData = useCallback(async () => {
    try {
      const [busRes, routeRes, scheduleRes, meRes] = await Promise.all([
        api.get('/agency/buses'),
        api.get('/agency/routes'),
        api.get('/agency/schedules'),
        api.get('/auth/me'),
      ]);
      setBuses(busRes.data);
      setRoutes(routeRes.data);
      setSchedules(scheduleRes.data);
      setProfile(meRes.data);
      setProfileForm({
        businessName: meRes.data.businessName || '',
        description: meRes.data.description || '',
        establishedYear: meRes.data.establishedYear || '',
        phone: meRes.data.phone || '',
      });
    } catch (err) {
      showMessage('error', 'Failed to load data. Please refresh.');
    }
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  const handleProfileSave = async (e) => {
    e.preventDefault();
    setProfileSaving(true);
    try {
      const res = await api.patch('/auth/me', profileForm);
      setProfile(res.data);
      showMessage('success', 'Profile updated successfully!');
    } catch (err) {
      showMessage('error', err.response?.data?.message || 'Failed to update profile');
    } finally {
      setProfileSaving(false);
    }
  };

  // ── Bus handlers ──────────────────────────────────────────────────────────
  const handleBusSubmit = async (e) => {
    e.preventDefault();
    try {
      await api.post('/agency/buses', busForm);
      setBusForm({ busNumber: '', totalSeats: '', busType: 'Non-AC', amenities: [] });
      fetchData();
      showMessage('success', 'Bus added successfully!');
    } catch (err) {
      showMessage('error', err.response?.data?.message || 'Failed to add bus');
    }
  };

  const handleDeleteBus = async (id) => {
    if (!window.confirm('Delete this bus?')) return;
    try {
      await api.delete(`/agency/buses/${id}`);
      fetchData();
      showMessage('success', 'Bus deleted.');
    } catch (err) {
      showMessage('error', err.response?.data?.message || 'Failed to delete bus');
    }
  };

  // ── Route handlers ────────────────────────────────────────────────────────
  const handleRouteSubmit = async (e) => {
    e.preventDefault();
    try {
      await api.post('/agency/routes', routeForm);
      setRouteForm({ startLocation: '', endLocation: '', intermediateStops: '', distanceKm: '', durationHours: '', startLat: null, startLng: null, endLat: null, endLng: null });
      fetchData();
      showMessage('success', 'Route added successfully!');
    } catch (err) {
      showMessage('error', err.response?.data?.message || 'Failed to add route');
    }
  };

  // Haversine great-circle distance (km) — used to auto-fill the distance
  // field once both endpoints are picked on the map, so the agency doesn't
  // have to look it up manually. (Straight-line, not road distance — a
  // reasonable default they can override.)
  const haversineKm = (lat1, lng1, lat2, lng2) => {
    const R = 6371;
    const toRad = d => (d * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  };

  const handlePickStart = (place) => {
    setRouteForm(p => {
      const next = { ...p, startLocation: place.label, startLat: place.lat, startLng: place.lng };
      if (next.endLat != null) {
        next.distanceKm = Math.round(haversineKm(next.startLat, next.startLng, next.endLat, next.endLng));
      }
      return next;
    });
  };

  const handlePickEnd = (place) => {
    setRouteForm(p => {
      const next = { ...p, endLocation: place.label, endLat: place.lat, endLng: place.lng };
      if (next.startLat != null) {
        next.distanceKm = Math.round(haversineKm(next.startLat, next.startLng, next.endLat, next.endLng));
      }
      return next;
    });
  };

  const handleDeleteRoute = async (id) => {
    if (!window.confirm('Delete this route?')) return;
    try {
      await api.delete(`/agency/routes/${id}`);
      fetchData();
      showMessage('success', 'Route deleted.');
    } catch (err) {
      showMessage('error', err.response?.data?.message || 'Failed to delete route');
    }
  };

  // ── Schedule handlers ─────────────────────────────────────────────────────
  const handleScheduleSubmit = async (e) => {
    e.preventDefault();
    try {
      await api.post('/agency/schedules', scheduleForm);
      setScheduleForm({ busId: '', routeId: '', departureTime: '', arrivalTime: '', pricePerSeat: '' });
      fetchData();
      showMessage('success', 'Schedule created successfully!');
    } catch (err) {
      showMessage('error', err.response?.data?.message || 'Failed to create schedule');
    }
  };

  // Delete with reason
  const handleDeleteSchedule = async () => {
    if (!deleteModal.reason.trim()) {
      showMessage('error', 'Please provide a reason for removing this schedule');
      return;
    }
    try {
      await api.delete(`/agency/schedules/${deleteModal.scheduleId}`, {
        data: { reason: deleteModal.reason.trim() }
      });
      setDeleteModal({ open: false, scheduleId: null, reason: '' });
      fetchData();
      showMessage('success', 'Schedule removed. All affected passenger bookings have been cancelled.');
    } catch (err) {
      showMessage('error', err.response?.data?.message || 'Failed to delete schedule');
    }
  };

  // Open full edit modal
  const openEditModal = (sch) => {
    const toLocal = (isoStr) => {
      const d = new Date(isoStr);
      const pad = n => String(n).padStart(2, '0');
      return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
    };
    setEditModal({
      open: true,
      schedule: sch,
      busId: sch.busId?._id || sch.busId,
      routeId: sch.routeId?._id || sch.routeId,
      departureTime: toLocal(sch.departureTime),
      arrivalTime: toLocal(sch.arrivalTime),
      pricePerSeat: sch.pricePerSeat,
      status: sch.status
    });
  };

  const closeEditModal = () => setEditModal({
    open: false, schedule: null, busId: '', routeId: '',
    departureTime: '', arrivalTime: '', pricePerSeat: '', status: 'active'
  });

  // Save full edit
  const handleSaveEdit = async () => {
    if (!editModal.departureTime || !editModal.arrivalTime) {
      showMessage('error', 'Departure and arrival times are required');
      return;
    }
    if (new Date(editModal.departureTime) >= new Date(editModal.arrivalTime)) {
      showMessage('error', 'Arrival time must be after departure time');
      return;
    }
    if (!editModal.pricePerSeat || Number(editModal.pricePerSeat) < 0) {
      showMessage('error', 'Please enter a valid price');
      return;
    }
    try {
      await api.put(`/agency/schedules/${editModal.schedule._id}`, {
        busId: editModal.busId,
        routeId: editModal.routeId,
        departureTime: editModal.departureTime,
        arrivalTime: editModal.arrivalTime,
        pricePerSeat: Number(editModal.pricePerSeat),
        status: editModal.status
      });
      closeEditModal();
      fetchData();
      showMessage('success', 'Schedule updated successfully!');
    } catch (err) {
      showMessage('error', err.response?.data?.message || 'Failed to update schedule');
    }
  };

  // Bookings
  const handleLoadBookings = async (scheduleId) => {
    if (!scheduleId) { setScheduleBookings([]); return; }
    setBookingsLoading(true);
    try {
      const res = await api.get(`/public/agency/schedules/${scheduleId}/bookings`);
      setScheduleBookings(res.data);
    } catch (err) {
      showMessage('error', 'Failed to load bookings');
      setScheduleBookings([]);
    } finally {
      setBookingsLoading(false);
    }
  };

  const selectedSchedule = schedules.find(sc => sc._id === selectedScheduleId);
  const selectedTotalSeats =
    selectedSchedule?.busId?.totalSeats ||
    buses.find(b => b._id === (selectedSchedule?.busId?._id || selectedSchedule?.busId))?.totalSeats || 0;
  const takenSeats = new Set(scheduleBookings.map(b => b.seatNumber));

  const toggleWalkInSeat = (n) =>
    setWalkInSeats(prev => prev.includes(n) ? prev.filter(x => x !== n) : [...prev, n]);

  const handleWalkInSubmit = async (e) => {
    e.preventDefault();
    if (walkInSeats.length === 0) return showMessage('error', 'Select at least one seat');
    setWalkInSaving(true);
    try {
      await api.post('/agency/bookings/walk-in', {
        scheduleId: selectedScheduleId,
        seats: walkInSeats,
        ...walkInForm,
      });
      showMessage('success', `${walkInSeats.length} seat(s) booked for ${walkInForm.customerName}`);
      setWalkInSeats([]);
      setWalkInForm({ customerName: '', customerPhone: '', paymentStatus: 'unpaid', notes: '' });
      setWalkInOpen(false);
    } catch (err) {
      showMessage('error', err.response?.data?.message || 'Failed to book seats');
    } finally {
      setWalkInSaving(false);
      handleLoadBookings(selectedScheduleId); // refresh either way - a conflict means seats changed
      setWalkInSeats([]);
    }
  };

  const handleMarkPayment = async (id, paymentStatus) => {
    try {
      await api.patch(`/agency/bookings/${id}/payment`, { paymentStatus });
      handleLoadBookings(selectedScheduleId);
    } catch (err) {
      showMessage('error', err.response?.data?.message || 'Failed to update payment');
    }
  };

  const handleCancelWalkIn = async (id) => {
    if (!window.confirm('Cancel this walk-in booking and release the seat?')) return;
    try {
      await api.delete(`/agency/bookings/${id}`);
      showMessage('success', 'Booking cancelled, seat released');
      handleLoadBookings(selectedScheduleId);
    } catch (err) {
      showMessage('error', err.response?.data?.message || 'Failed to cancel booking');
    }
  };

  const tabs = ['buses', 'routes', 'schedules', 'bookings', 'profile'];

  return (
    <div style={{ background: 'var(--mist)', minHeight: '85vh' }}>
      <div className="dash-header">
        <div className="container">
          <span className="mono" style={{ fontSize: '0.72rem', letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--marigold)' }}>Agency console</span>
          <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 'clamp(1.5rem, 3vw, 2rem)', margin: '0.5rem 0 0.4rem' }}>
            {user?.businessName || user?.name}
          </h1>
          <p style={{ color: '#b7bcda', margin: 0 }}>Manage your buses, routes, schedules and bookings</p>
        </div>
      </div>

      <div className="container" style={{ padding: '2rem 1.5rem 3rem' }}>
        {user?.verificationStatus === 'pending' && (
          <div className="alert alert-info" style={{ marginBottom: '1.25rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <span className="badge badge-marigold">Pending review</span>
            Your agency is awaiting admin verification. Your schedules won't appear to passengers until you're verified — you can still set everything up in the meantime.
          </div>
        )}
        {user?.verificationStatus === 'rejected' && (
          <div className="alert alert-error" style={{ marginBottom: '1.25rem' }}>
            Your agency was not approved. Contact support if you believe this was a mistake.
          </div>
        )}

        {error && <div style={alertStyle('error')}>{error}</div>}
        {success && <div style={alertStyle('success')}>{success}</div>}

        {/* Quick stats */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '0.85rem', marginBottom: '1.75rem' }}>
          <QuickStat label="Buses" value={buses.length} delay={1} />
          <QuickStat label="Routes" value={routes.length} delay={2} />
          <QuickStat label="Schedules" value={schedules.length} delay={3} />
          <QuickStat label="Active" value={schedules.filter(s => s.status === 'active').length} delay={4} accent="leaf" />
        </div>

        {/* Tabs */}
        <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.75rem', flexWrap: 'wrap' }}>
          {tabs.map(tab => (
            <button key={tab} onClick={() => setActiveTab(tab)} className={`btn ${activeTab === tab ? 'btn-dark' : 'btn-outline'}`}>
              {tab === 'buses' && '🚌 '}
              {tab === 'routes' && '🗺️ '}
              {tab === 'schedules' && '📅 '}
              {tab === 'bookings' && '🎫 '}
              {tab === 'profile' && '🏢 '}
              {tab.charAt(0).toUpperCase() + tab.slice(1)}
            </button>
          ))}
        </div>

      {/* ─── BUSES TAB ─── */}
      {activeTab === 'buses' && (
        <div>
          <h2 style={sectionTitle}>Add New Bus</h2>
          <form onSubmit={handleBusSubmit} style={formCard}>
            <div style={formRow}>
              <div style={fieldWrap}>
                <label style={labelStyle}>Bus Number / Registration</label>
                <input type="text" value={busForm.busNumber}
                  onChange={e => setBusForm(p => ({ ...p, busNumber: e.target.value }))}
                  required placeholder="BA-1-KH-1234" style={inputStyle} />
              </div>
              <div style={fieldWrap}>
                <label style={labelStyle}>Total Seats</label>
                <input type="number" value={busForm.totalSeats}
                  onChange={e => setBusForm(p => ({ ...p, totalSeats: e.target.value }))}
                  required min="1" max="100" placeholder="40" style={inputStyle} />
              </div>
              <div style={fieldWrap}>
                <label style={labelStyle}>Bus Type</label>
                <select value={busForm.busType}
                  onChange={e => setBusForm(p => ({ ...p, busType: e.target.value }))}
                  style={inputStyle}>
                  {BUS_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>
            </div>
            <div style={{ marginBottom: '1rem' }}>
              <label style={labelStyle}>Amenities</label>
              <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                {AMENITY_OPTIONS.map(a => {
                  const active = busForm.amenities.includes(a);
                  return (
                    <button
                      key={a}
                      type="button"
                      onClick={() => setBusForm(p => ({
                        ...p,
                        amenities: active ? p.amenities.filter(x => x !== a) : [...p.amenities, a],
                      }))}
                      className={`badge ${active ? 'badge-dark' : 'badge-slate'}`}
                      style={{ cursor: 'pointer', border: 'none' }}
                    >
                      {active ? '✓ ' : '+ '}{a}
                    </button>
                  );
                })}
              </div>
            </div>
            <button type="submit" style={addBtn}>+ Add Bus</button>
          </form>

          <h2 style={sectionTitle}>Your Buses ({buses.length})</h2>
          {buses.length === 0 ? <EmptyState msg="No buses added yet. Add your first bus above." /> : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: '1rem' }}>
              {buses.map((bus, i) => (
                <Reveal key={bus._id} delay={Math.min((i % 4) + 1, 4)} className="card card-pad">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.6rem' }}>
                    <div
                      style={{
                        width: '38px', height: '38px', borderRadius: '10px',
                        background: 'var(--marigold-light)', display: 'flex',
                        alignItems: 'center', justifyContent: 'center', fontSize: '1.1rem',
                      }}
                    >
                      🚌
                    </div>
                    <button onClick={() => handleDeleteBus(bus._id)} style={deleteBtn}>Delete</button>
                  </div>
                  <div className="mono" style={{ fontWeight: 700, fontSize: '1.02rem', color: 'var(--ink)' }}>{bus.busNumber}</div>
                  <div style={{ fontSize: '0.85rem', color: 'var(--slate)', marginTop: '0.25rem' }}>
                    {bus.totalSeats} seats · {bus.busType || 'Non-AC'}
                  </div>
                  {bus.amenities?.length > 0 && (
                    <div style={{ display: 'flex', gap: '0.3rem', flexWrap: 'wrap', marginTop: '0.5rem' }}>
                      {bus.amenities.map(a => <span key={a} className="badge badge-slate" style={{ fontSize: '0.62rem' }}>{a}</span>)}
                    </div>
                  )}
                  <div style={{ fontSize: '0.75rem', color: 'var(--slate-light)', marginTop: '0.5rem' }}>
                    Added {new Date(bus.createdAt).toLocaleDateString()}
                  </div>
                </Reveal>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ─── ROUTES TAB ─── */}
      {activeTab === 'routes' && (
        <div>
          <h2 style={sectionTitle}>Add New Route</h2>
          <form onSubmit={handleRouteSubmit} style={formCard}>
            <div style={formRow}>
              <div style={fieldWrap}>
                <PlaceSearch
                  label="From (search a place, like Google Maps)"
                  placeholder="Search e.g. Kathmandu"
                  value={routeForm.startLat != null ? { label: routeForm.startLocation } : null}
                  onSelect={handlePickStart}
                />
              </div>
              <div style={fieldWrap}>
                <PlaceSearch
                  label="To"
                  placeholder="Search e.g. Pokhara"
                  value={routeForm.endLat != null ? { label: routeForm.endLocation } : null}
                  onSelect={handlePickEnd}
                />
              </div>
            </div>

            <div style={{ marginBottom: '1rem' }}>
              <MapView
                legs={routeForm.startLat != null && routeForm.endLat != null ? [{
                  start: { lat: routeForm.startLat, lng: routeForm.startLng, label: routeForm.startLocation },
                  end: { lat: routeForm.endLat, lng: routeForm.endLng, label: routeForm.endLocation },
                }] : []}
                height={280}
                actualDurationHours={routeForm.durationHours ? Number(routeForm.durationHours) : null}
              />
              {routeForm.startLat != null && routeForm.endLat != null && !routeForm.durationHours && (
                <p style={{ fontSize: '0.78rem', color: 'var(--slate-light)', marginTop: '0.4rem' }}>
                  💡 The map draws the real road shape, but won't show a travel time until you fill in
                  "Duration (hrs)" below with the actual bus travel time — we don't guess it from road speed,
                  since that's usually way off for mountain highways.
                </p>
              )}
            </div>

            <div style={formRow}>
              <div style={{ ...fieldWrap, flex: 2 }}>
                <label style={labelStyle}>Intermediate Stops (comma separated)</label>
                <input type="text" value={routeForm.intermediateStops}
                  onChange={e => setRouteForm(p => ({ ...p, intermediateStops: e.target.value }))}
                  placeholder="Mugling, Dumre" style={inputStyle} />
              </div>
              <div style={fieldWrap}>
                <label style={labelStyle}>Distance (km) <span style={{ color: 'var(--slate-light)', fontWeight: 400 }}>(auto-filled)</span></label>
                <input type="number" value={routeForm.distanceKm}
                  onChange={e => setRouteForm(p => ({ ...p, distanceKm: e.target.value }))}
                  placeholder="200" min="1" style={inputStyle} />
              </div>
              <div style={fieldWrap}>
                <label style={labelStyle}>Duration (hrs)</label>
                <input type="number" value={routeForm.durationHours}
                  onChange={e => setRouteForm(p => ({ ...p, durationHours: e.target.value }))}
                  placeholder="6" min="0.5" step="0.5" style={inputStyle} />
              </div>
            </div>
            <button type="submit" style={addBtn}>+ Add Route</button>
          </form>

          <h2 style={sectionTitle}>Your Routes ({routes.length})</h2>
          {routes.length === 0 ? <EmptyState msg="No routes added yet." /> : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: '1rem' }}>
              {routes.map((route, i) => (
                <Reveal key={route._id} delay={Math.min((i % 4) + 1, 4)} className="ticket">
                  <div className="ticket-body">
                    <p style={{ margin: '0.1rem 0', fontWeight: 700, color: 'var(--midnight)', fontSize: '1rem' }}>
                      📍 {route.startLocation} → {route.endLocation}
                    </p>
                    {route.intermediateStops?.length > 0 && (
                      <p style={{ margin: '0.3rem 0', color: 'var(--slate-light)', fontSize: '0.8rem' }}>
                        🛑 {route.intermediateStops.join(' → ')}
                      </p>
                    )}
                    <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.6rem', flexWrap: 'wrap' }}>
                      {route.distanceKm && <span className="badge badge-slate">{route.distanceKm} km</span>}
                      {route.durationHours && <span className="badge badge-slate">{route.durationHours} hrs</span>}
                    </div>
                    <button onClick={() => handleDeleteRoute(route._id)} style={{ ...deleteBtn, marginTop: '0.85rem' }}>Delete</button>
                  </div>
                </Reveal>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ─── SCHEDULES TAB ─── */}
      {activeTab === 'schedules' && (
        <div>
          <h2 style={sectionTitle}>Create Schedule</h2>
          {buses.length === 0 || routes.length === 0 ? (
            <div style={alertStyle('error')}>
              You need at least one bus and one route before creating a schedule.
            </div>
          ) : (
            <form onSubmit={handleScheduleSubmit} style={formCard}>
              <div style={formRow}>
                <div style={fieldWrap}>
                  <label style={labelStyle}>Bus</label>
                  <select value={scheduleForm.busId}
                    onChange={e => setScheduleForm(p => ({ ...p, busId: e.target.value }))}
                    required style={inputStyle}>
                    <option value="">Select a bus</option>
                    {buses.map(bus => (
                      <option key={bus._id} value={bus._id}>{bus.busNumber} ({bus.totalSeats} seats)</option>
                    ))}
                  </select>
                </div>
                <div style={fieldWrap}>
                  <label style={labelStyle}>Route</label>
                  <select value={scheduleForm.routeId}
                    onChange={e => setScheduleForm(p => ({ ...p, routeId: e.target.value }))}
                    required style={inputStyle}>
                    <option value="">Select a route</option>
                    {routes.map(route => (
                      <option key={route._id} value={route._id}>{route.startLocation} → {route.endLocation}</option>
                    ))}
                  </select>
                </div>
                <div style={fieldWrap}>
                  <label style={labelStyle}>Price per Seat (Rs.)</label>
                  <input type="number" value={scheduleForm.pricePerSeat}
                    onChange={e => setScheduleForm(p => ({ ...p, pricePerSeat: e.target.value }))}
                    required min="0" step="0.01" placeholder="800" style={inputStyle} />
                </div>
              </div>
              <div style={formRow}>
                <div style={fieldWrap}>
                  <label style={labelStyle}>Departure Time</label>
                  <input type="datetime-local" value={scheduleForm.departureTime}
                    onChange={e => setScheduleForm(p => ({ ...p, departureTime: e.target.value }))}
                    required style={inputStyle} />
                </div>
                <div style={fieldWrap}>
                  <label style={labelStyle}>Arrival Time</label>
                  <input type="datetime-local" value={scheduleForm.arrivalTime}
                    onChange={e => setScheduleForm(p => ({ ...p, arrivalTime: e.target.value }))}
                    required style={inputStyle} />
                </div>
                <div style={{ display: 'flex', alignItems: 'flex-end' }}>
                  <button type="submit" style={addBtn}>+ Create Schedule</button>
                </div>
              </div>
            </form>
          )}

          <h2 style={sectionTitle}>Your Schedules ({schedules.length})</h2>
          {schedules.length === 0 ? <EmptyState msg="No schedules yet. Create your first schedule above." /> : (
            <Reveal style={tableWrap}>
              <table style={tableStyle}>
                <thead>
                  <tr style={thRow}>
                    <th style={th}>Bus</th>
                    <th style={th}>Route</th>
                    <th style={th}>Departure</th>
                    <th style={th}>Arrival</th>
                    <th style={th}>Price</th>
                    <th style={th}>Seats Left</th>
                    <th style={th}>Status</th>
                    <th style={th}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {schedules.map(sch => (
                    <tr key={sch._id} style={trStyle}>
                      <td style={td}>{sch.busId?.busNumber || '—'}</td>
                      <td style={td}>{sch.routeId ? `${sch.routeId.startLocation} → ${sch.routeId.endLocation}` : '—'}</td>
                      <td style={td}>{sch.departureTime ? new Date(sch.departureTime).toLocaleString() : '—'}</td>
                      <td style={td}>{sch.arrivalTime ? new Date(sch.arrivalTime).toLocaleString() : '—'}</td>
                      <td style={td}>Rs. {sch.pricePerSeat}</td>
                      <td style={td}>{sch.availableSeats}</td>
                      <td style={td}>
                        <span className={`badge ${sch.status === 'active' ? 'badge-leaf' : 'badge-sindoor'}`}>
                          {sch.status}
                        </span>
                      </td>
                      <td style={{ ...td, display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                        <button onClick={() => openEditModal(sch)}
                          style={{ ...deleteBtn, backgroundColor: 'var(--midnight-3)' }}>
                          ✏️ Edit
                        </button>
                        <button
                          onClick={() => setDeleteModal({ open: true, scheduleId: sch._id, reason: '' })}
                          style={deleteBtn}>
                          🗑️ Delete
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Reveal>
          )}
        </div>
      )}

      {/* ─── BOOKINGS TAB ─── */}
      {activeTab === 'bookings' && (
        <div>
          <h2 style={sectionTitle}>View Bookings by Schedule</h2>
          <div style={{ marginBottom: '1.5rem' }}>
            <label style={labelStyle}>Select a schedule:</label>
            <select value={selectedScheduleId}
              onChange={e => { setSelectedScheduleId(e.target.value); setWalkInOpen(false); setWalkInSeats([]); handleLoadBookings(e.target.value); }}
              style={{ ...inputStyle, maxWidth: '500px' }}>
              <option value="">— Choose a schedule —</option>
              {schedules.map(sch => (
                <option key={sch._id} value={sch._id}>
                  {sch.busId?.busNumber} | {sch.routeId?.startLocation} → {sch.routeId?.endLocation} | {sch.departureTime ? new Date(sch.departureTime).toLocaleString() : ''}
                </option>
              ))}
            </select>
          </div>

          {bookingsLoading && <p style={{ color: 'var(--slate)' }}>Loading bookings...</p>}

          {selectedScheduleId && (
            <div style={{ marginBottom: '1.5rem' }}>
              <button style={addBtn} onClick={() => setWalkInOpen(o => !o)}>
                {walkInOpen ? 'Close' : '+ Add walk-in booking'}
              </button>
              {walkInOpen && (
                <form onSubmit={handleWalkInSubmit} style={{ ...formCard, marginTop: '1rem', marginBottom: 0 }}>
                  <h3 style={{ marginTop: 0 }}>Book seats sold in person</h3>
                  <label style={labelStyle}>
                    Select seats ({walkInSeats.length} selected)
                  </label>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', marginBottom: '0.5rem' }}>
                    {Array.from({ length: selectedTotalSeats }, (_, i) => i + 1).map(n => {
                      const taken = takenSeats.has(n);
                      const chosen = walkInSeats.includes(n);
                      return (
                        <button type="button" key={n} disabled={taken}
                          onClick={() => toggleWalkInSeat(n)}
                          style={{
                            width: '2.6rem', height: '2.4rem', borderRadius: 'var(--radius-sm)',
                            border: '1px solid var(--line-strong)', fontWeight: 600,
                            cursor: taken ? 'not-allowed' : 'pointer',
                            background: taken ? 'var(--line)' : chosen ? 'var(--marigold)' : 'var(--paper)',
                            color: taken ? 'var(--slate-light)' : 'var(--midnight)',
                            textDecoration: taken ? 'line-through' : 'none',
                          }}>{n}</button>
                      );
                    })}
                  </div>
                  <p style={{ fontSize: '0.78rem', color: 'var(--slate-light)', margin: '0 0 1rem' }}>
                    Greyed seats are already booked. Up to 10 seats per booking.
                  </p>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem' }}>
                    <div>
                      <label style={labelStyle}>Customer name *</label>
                      <input style={inputStyle} required value={walkInForm.customerName}
                        onChange={e => setWalkInForm(p => ({ ...p, customerName: e.target.value }))} />
                    </div>
                    <div>
                      <label style={labelStyle}>Phone number *</label>
                      <input style={inputStyle} required value={walkInForm.customerPhone}
                        onChange={e => setWalkInForm(p => ({ ...p, customerPhone: e.target.value }))} />
                    </div>
                    <div>
                      <label style={labelStyle}>Payment</label>
                      <select style={inputStyle} value={walkInForm.paymentStatus}
                        onChange={e => setWalkInForm(p => ({ ...p, paymentStatus: e.target.value }))}>
                        <option value="unpaid">Unpaid</option>
                        <option value="paid">Paid</option>
                      </select>
                    </div>
                  </div>
                  <div style={{ marginTop: '1rem' }}>
                    <label style={labelStyle}>Notes (optional)</label>
                    <input style={inputStyle} maxLength={300} value={walkInForm.notes}
                      onChange={e => setWalkInForm(p => ({ ...p, notes: e.target.value }))} />
                  </div>
                  <button type="submit" disabled={walkInSaving} style={{ ...addBtn, marginTop: '1rem' }}>
                    {walkInSaving ? 'Booking…' : `Book ${walkInSeats.length || ''} seat${walkInSeats.length === 1 ? '' : 's'}`}
                  </button>
                </form>
              )}
            </div>
          )}

          {!bookingsLoading && selectedScheduleId && (
            scheduleBookings.length === 0 ? (
              <EmptyState msg="No confirmed bookings for this schedule." />
            ) : (
              <>
                <p style={{ color: 'var(--slate)', marginBottom: '0.75rem' }}>
                  {scheduleBookings.length} confirmed booking{scheduleBookings.length !== 1 ? 's' : ''}
                </p>
                <Reveal style={tableWrap}>
                  <table style={tableStyle}>
                    <thead>
                      <tr style={thRow}>
                        <th style={th}>Passenger (account)</th>
                        <th style={th}>Traveler</th>
                        <th style={th}>Contact</th>
                        <th style={th}>Seat #</th>
                        <th style={th}>Booked At</th>
                        <th style={th}>Payment</th>
                        <th style={th}>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {scheduleBookings.map(b => (
                        <tr key={b._id} style={trStyle}>
                          <td style={td}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                              <strong>{b.source === 'walk-in' ? b.walkInName : (b.passengerId?.name || '—')}</strong>
                              {b.source === 'walk-in' && (
                                <span className="badge badge-slate" style={{ fontSize: '0.62rem' }}>walk-in</span>
                              )}
                              {b.passengerBookingCount > 1 && (
                                <span className="badge badge-slate" title="Confirmed bookings across all agencies" style={{ fontSize: '0.62rem' }}>
                                  {b.passengerBookingCount}× returning
                                </span>
                              )}
                              {b.passengerId?.verificationStatus && b.passengerId.verificationStatus !== 'verified' && (
                                <span className="badge badge-marigold" style={{ fontSize: '0.62rem' }}>unverified</span>
                              )}
                            </div>
                          </td>
                          <td style={td}>
                            {b.travelerName ? (
                              <div>
                                <div>{b.travelerName}</div>
                                <div style={{ fontSize: '0.78rem', color: 'var(--slate-light)' }}>
                                  {[b.travelerAge && `${b.travelerAge}y`, b.travelerGender].filter(Boolean).join(' · ') || '—'}
                                </div>
                                {b.specialRequests && (
                                  <div style={{ fontSize: '0.78rem', color: 'var(--marigold-dark)', marginTop: '0.15rem' }}>
                                    📝 {b.specialRequests}
                                  </div>
                                )}
                              </div>
                            ) : (
                              <span style={{ color: 'var(--slate-light)' }}>Same as account</span>
                            )}
                          </td>
                          <td style={td}>
                            {b.source === 'walk-in' ? (
                              <a href={`tel:${b.walkInPhone}`} style={{ color: 'var(--midnight)', textDecoration: 'none' }}>{b.walkInPhone}</a>
                            ) : (<>
                            <a href={`mailto:${b.passengerId?.email}`} style={{ color: 'var(--midnight)', textDecoration: 'none', display: 'block' }}>
                              {b.passengerId?.email || '—'}
                            </a>
                            <a href={`tel:${b.passengerId?.phone}`} style={{ color: 'var(--slate)', textDecoration: 'none', fontSize: '0.85rem' }}>
                              {b.passengerId?.phone || '—'}
                            </a>
                            </>)}
                          </td>
                          <td style={td}><strong>Seat {b.seatNumber}</strong></td>
                          <td style={td}>{new Date(b.bookingTime).toLocaleString()}</td>
                          <td style={td}>
                            <span className={`badge ${b.paymentStatus === 'paid' ? 'badge-leaf' : b.paymentStatus === 'refunded' ? 'badge-slate' : 'badge-marigold'}`}>
                              {b.paymentStatus || 'unpaid'}
                            </span>
                          </td>
                          <td style={td}>
                            <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                              {b.paymentStatus !== 'refunded' && (
                                <button style={smallBtn}
                                  onClick={() => handleMarkPayment(b._id, b.paymentStatus === 'paid' ? 'unpaid' : 'paid')}>
                                  {b.paymentStatus === 'paid' ? 'Mark unpaid' : 'Mark paid'}
                                </button>
                              )}
                              {b.source === 'walk-in' && (
                                <button style={{ ...smallBtn, color: 'var(--danger, #b3261e)' }}
                                  onClick={() => handleCancelWalkIn(b._id)}>Cancel</button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </Reveal>
              </>
            )
          )}
        </div>
      )}

      {/* ─── DELETE REASON MODAL ─── */}
      {deleteModal.open && (
        <div style={modalOverlay}>
          <div style={modalBox}>
            <h3 style={{ margin: '0 0 0.75rem', color: 'var(--sindoor)' }}>🗑️ Remove Schedule</h3>
            <p style={{ color: 'var(--slate)', fontSize: '0.9rem', marginBottom: '1rem' }}>
              All passengers with confirmed bookings on this schedule will have their bookings
              automatically cancelled with the reason you provide below.
            </p>
            <label style={labelStyle}>Reason for removal *</label>
            <textarea
              value={deleteModal.reason}
              onChange={e => setDeleteModal(p => ({ ...p, reason: e.target.value }))}
              placeholder="e.g. Natural disaster on route, Vehicle breakdown, Route discontinued..."
              rows={3}
              style={{ ...inputStyle, resize: 'vertical', marginBottom: '1rem' }}
            />
            <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'flex-end' }}>
              <button onClick={() => setDeleteModal({ open: false, scheduleId: null, reason: '' })} style={cancelModalBtn}>
                Cancel
              </button>
              <button onClick={handleDeleteSchedule} style={{ ...addBtn, backgroundColor: 'var(--sindoor)' }}>
                Confirm Remove
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─── FULL EDIT SCHEDULE MODAL ─── */}
      {editModal.open && (
        <div style={modalOverlay}>
          <div style={{ ...modalBox, maxWidth: '640px' }}>
            <h3 style={{ margin: '0 0 0.25rem', color: 'var(--midnight)' }}>✏️ Edit Schedule</h3>
            <p style={{ color: 'var(--slate)', fontSize: '0.85rem', marginBottom: '1.25rem' }}>
              Update any details below — bus, route, times, price, or status.
            </p>

            <div style={formRow}>
              <div style={fieldWrap}>
                <label style={labelStyle}>Bus</label>
                <select value={editModal.busId}
                  onChange={e => setEditModal(p => ({ ...p, busId: e.target.value }))}
                  style={inputStyle}>
                  {buses.map(bus => (
                    <option key={bus._id} value={bus._id}>{bus.busNumber} ({bus.totalSeats} seats)</option>
                  ))}
                </select>
              </div>
              <div style={fieldWrap}>
                <label style={labelStyle}>Route</label>
                <select value={editModal.routeId}
                  onChange={e => setEditModal(p => ({ ...p, routeId: e.target.value }))}
                  style={inputStyle}>
                  {routes.map(route => (
                    <option key={route._id} value={route._id}>{route.startLocation} → {route.endLocation}</option>
                  ))}
                </select>
              </div>
            </div>

            <div style={formRow}>
              <div style={fieldWrap}>
                <label style={labelStyle}>Departure Time</label>
                <input type="datetime-local" value={editModal.departureTime}
                  onChange={e => setEditModal(p => ({ ...p, departureTime: e.target.value }))}
                  style={inputStyle} />
              </div>
              <div style={fieldWrap}>
                <label style={labelStyle}>Arrival Time</label>
                <input type="datetime-local" value={editModal.arrivalTime}
                  onChange={e => setEditModal(p => ({ ...p, arrivalTime: e.target.value }))}
                  style={inputStyle} />
              </div>
            </div>

            <div style={formRow}>
              <div style={fieldWrap}>
                <label style={labelStyle}>Price per Seat (Rs.)</label>
                <input type="number" value={editModal.pricePerSeat} min="0" step="0.01"
                  onChange={e => setEditModal(p => ({ ...p, pricePerSeat: e.target.value }))}
                  style={inputStyle} />
              </div>
              <div style={fieldWrap}>
                <label style={labelStyle}>Status</label>
                <select value={editModal.status}
                  onChange={e => setEditModal(p => ({ ...p, status: e.target.value }))}
                  style={inputStyle}>
                  <option value="active">Active</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'flex-end', marginTop: '0.5rem' }}>
              <button onClick={closeEditModal} style={cancelModalBtn}>Cancel</button>
              <button onClick={handleSaveEdit} style={addBtn}>Save Changes</button>
            </div>
          </div>
        </div>
      )}

      {/* ─── PROFILE TAB ─── */}
      {activeTab === 'profile' && (
        <div>
          <h2 style={sectionTitle}>Agency Profile</h2>
          <p style={{ color: 'var(--slate)', fontSize: '0.88rem', marginTop: '-0.5rem', marginBottom: '1.25rem' }}>
            This is what passengers see when they view your buses and routes.
          </p>
          <form onSubmit={handleProfileSave} style={formCard}>
            <div style={formRow}>
              <div style={{ ...fieldWrap, flex: 2 }}>
                <label style={labelStyle}>Business Name</label>
                <input type="text" value={profileForm.businessName}
                  onChange={e => setProfileForm(p => ({ ...p, businessName: e.target.value }))}
                  required style={inputStyle} />
              </div>
              <div style={fieldWrap}>
                <label style={labelStyle}>Established Year</label>
                <input type="number" value={profileForm.establishedYear}
                  onChange={e => setProfileForm(p => ({ ...p, establishedYear: e.target.value }))}
                  placeholder="2015" min="1950" max={new Date().getFullYear()} style={inputStyle} />
              </div>
              <div style={fieldWrap}>
                <label style={labelStyle}>Contact Phone</label>
                <input type="tel" value={profileForm.phone}
                  onChange={e => setProfileForm(p => ({ ...p, phone: e.target.value }))}
                  style={inputStyle} />
              </div>
            </div>
            <div style={{ marginBottom: '1rem' }}>
              <label style={labelStyle}>About your agency <span style={{ color: 'var(--slate-light)', fontWeight: 400 }}>(shown to passengers, max 800 chars)</span></label>
              <textarea value={profileForm.description}
                onChange={e => setProfileForm(p => ({ ...p, description: e.target.value.slice(0, 800) }))}
                rows={4} maxLength={800}
                placeholder="Tell passengers about your agency — years of service, fleet, routes you specialize in..."
                style={{ ...inputStyle, resize: 'vertical', fontFamily: 'inherit' }} />
              <div style={{ fontSize: '0.75rem', color: 'var(--slate-light)', marginTop: '0.25rem', textAlign: 'right' }}>
                {profileForm.description.length}/800
              </div>
            </div>

            {profile && (
              <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1rem', flexWrap: 'wrap' }}>
                <span className={`badge ${profile.verificationStatus === 'verified' ? 'badge-leaf' : profile.verificationStatus === 'rejected' ? 'badge-sindoor' : 'badge-marigold'}`}>
                  {profile.verificationStatus === 'verified' ? '✓ Verified agency' : profile.verificationStatus === 'rejected' ? 'Rejected' : 'Pending verification'}
                </span>
              </div>
            )}

            <button type="submit" disabled={profileSaving} style={addBtn}>
              {profileSaving ? 'Saving...' : 'Save Profile'}
            </button>
          </form>
        </div>
      )}
      </div>
    </div>
  );
};

// ── Shared components & styles ────────────────────────────────────────────────

const EmptyState = ({ msg }) => (
  <div style={{
    textAlign: 'center', padding: '3rem', backgroundColor: 'var(--mist)',
    border: '2px dashed var(--line)', borderRadius: '8px', color: 'var(--slate-light)',
  }}>{msg}</div>
);

const QuickStat = ({ label, value, delay, accent = 'marigold' }) => (
  <Reveal delay={delay} className="card card-pad" style={{ borderTop: `3px solid var(--${accent})`, textAlign: 'center' }}>
    <div className="mono stat-number" style={{ fontSize: '1.6rem', fontWeight: 600, color: 'var(--midnight)' }}>{value}</div>
    <div style={{ fontSize: '0.78rem', color: 'var(--slate)', marginTop: '0.2rem' }}>{label}</div>
  </Reveal>
);

const alertStyle = (type) => ({
  padding: '0.85rem 1rem', borderRadius: '6px', marginBottom: '1rem', fontSize: '0.9rem',
  backgroundColor: type === 'success' ? 'var(--leaf-light)' : 'var(--sindoor-light)',
  color: type === 'success' ? 'var(--leaf)' : 'var(--sindoor)',
  border: `1px solid ${type === 'success' ? '#bfe8cf' : '#f3c6c3'}`,
});

const tabBtn = (active) => ({
  padding: '0.6rem 1.2rem', border: 'none',
  borderBottom: active ? '2px solid var(--midnight)' : '2px solid transparent',
  backgroundColor: 'transparent', color: active ? 'var(--midnight)' : 'var(--slate)',
  fontWeight: active ? 700 : 500, cursor: 'pointer', fontSize: '0.95rem', transition: 'all 0.15s',
});

const sectionTitle = { color: 'var(--ink)', fontFamily: 'var(--font-display)', fontSize: '1.15rem', margin: '0 0 1rem' };
const formCard = { backgroundColor: 'var(--paper)', border: '1px solid var(--line)', borderRadius: 'var(--radius-md)', padding: '1.5rem', marginBottom: '2rem', boxShadow: 'var(--shadow-sm)' };
const formRow = { display: 'flex', gap: '1rem', flexWrap: 'wrap', marginBottom: '1rem' };
const fieldWrap = { flex: 1, minWidth: '160px' };
const labelStyle = { display: 'block', marginBottom: '0.35rem', fontWeight: 600, fontSize: '0.82rem', color: 'var(--slate)' };
const inputStyle = { width: '100%', padding: '0.65rem 0.85rem', border: '1px solid var(--line-strong)', borderRadius: 'var(--radius-sm)', fontSize: '0.95rem', fontFamily: 'var(--font-body)' };
const smallBtn = { padding: '0.3rem 0.6rem', background: 'var(--paper)', border: '1px solid var(--line-strong)', borderRadius: 'var(--radius-sm)', cursor: 'pointer', fontSize: '0.78rem', fontWeight: 600 };
const addBtn = { padding: '0.65rem 1.3rem', backgroundColor: 'var(--marigold)', color: 'var(--midnight)', border: 'none', borderRadius: 'var(--radius-sm)', cursor: 'pointer', fontWeight: 700, whiteSpace: 'nowrap' };
const deleteBtn = { padding: '0.35rem 0.8rem', backgroundColor: 'var(--sindoor-light)', color: 'var(--sindoor)', border: '1px solid #f3c6c3', borderRadius: 'var(--radius-sm)', cursor: 'pointer', fontSize: '0.85rem', fontWeight: 600 };
const cancelModalBtn = { padding: '0.65rem 1.3rem', border: '1px solid var(--line-strong)', borderRadius: 'var(--radius-sm)', cursor: 'pointer', backgroundColor: 'var(--paper)', color: 'var(--ink)', fontWeight: 600 };
const modalOverlay = { position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(22,26,61,0.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 };
const modalBox = { backgroundColor: 'var(--paper)', borderRadius: 'var(--radius-lg)', padding: '1.75rem', width: '100%', maxWidth: '500px', boxShadow: 'var(--shadow-lg)' };
const tableWrap = { overflowX: 'auto', border: '1px solid var(--line)', borderRadius: 'var(--radius-md)' };
const tableStyle = { width: '100%', borderCollapse: 'collapse', backgroundColor: 'var(--paper)' };
const thRow = { backgroundColor: 'var(--mist)' };
const th = { textAlign: 'left', padding: '0.75rem 1rem', fontWeight: 700, fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.03em', color: 'var(--slate)', borderBottom: '1px solid var(--line-strong)' };
const trStyle = { borderBottom: '1px solid var(--line)' };
const td = { padding: '0.85rem 1rem', fontSize: '0.9rem', color: 'var(--ink)' };

export default AgencyDashboard;
