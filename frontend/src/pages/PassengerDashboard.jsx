import React, { useState, useEffect, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import CityAutocomplete from '../components/CityAutocomplete';
import Reveal from '../components/Reveal';
import MapView from '../components/MapView';

const PassengerDashboard = () => {
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const [activeTab, setActiveTab] = useState('search');

  // Search state
  const [searchForm, setSearchForm] = useState({
    from: searchParams.get('from') || '',
    to: searchParams.get('to') || '',
    date: '',
  });
  const [locations, setLocations] = useState({ from: [], to: [] });
  const [schedules, setSchedules] = useState([]);
  const [searchDone, setSearchDone] = useState(false);
  const [routePlan, setRoutePlan] = useState(null);
  const [routePlanLoading, setRoutePlanLoading] = useState(false);
  const [searchLoading, setSearchLoading] = useState(false);

  // Seat selection state
  const [selectedSchedule, setSelectedSchedule] = useState(null);
  const [seatMap, setSeatMap] = useState([]);
  const [selectedSeat, setSelectedSeat] = useState(null);
  const [travelerForm, setTravelerForm] = useState({ travelerName: '', travelerAge: '', travelerGender: '', specialRequests: '' });
  const [seatLoading, setSeatLoading] = useState(false);

  // My bookings state
  const [myBookings, setMyBookings] = useState([]);
  const [bookingsLoading, setBookingsLoading] = useState(false);
  const [expandedBookingId, setExpandedBookingId] = useState(null);
  const [payModalBooking, setPayModalBooking] = useState(null);
  const [payLoading, setPayLoading] = useState(false);
  const [payError, setPayError] = useState('');

  // Ask the server for a signed eSewa payload, then POST it to eSewa via a hidden form.
  const handlePayWithEsewa = async () => {
    setPayLoading(true);
    setPayError('');
    try {
      const res = await api.post('/passenger/payments/esewa/initiate', { bookingId: payModalBooking._id });
      const form = document.createElement('form');
      form.method = 'POST';
      form.action = res.data.url;
      Object.entries(res.data.fields).forEach(([name, value]) => {
        const input = document.createElement('input');
        input.type = 'hidden';
        input.name = name;
        input.value = value;
        form.appendChild(input);
      });
      document.body.appendChild(form);
      form.submit();
    } catch (err) {
      setPayError(err.response?.data?.message || 'Could not start the payment. Please try again.');
      setPayLoading(false);
    }
  };

  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const showMsg = (type, msg) => {
    if (type === 'success') { setSuccess(msg); setError(''); }
    else { setError(msg); setSuccess(''); }
    setTimeout(() => { setSuccess(''); setError(''); }, 5000);
  };

  // Load distinct locations for dropdowns
  useEffect(() => {
    api.get('/public/routes').then(res => {
      const froms = [...new Set(res.data.map(r => r.startLocation))].sort();
      const tos = [...new Set(res.data.map(r => r.endLocation))].sort();
      setLocations({ from: froms, to: tos });
    }).catch(() => {});
  }, []);

  // Fetch my bookings
  const fetchMyBookings = useCallback(async () => {
    setBookingsLoading(true);
    try {
      const res = await api.get('/passenger/bookings');
      setMyBookings(res.data);
    } catch (err) {
      showMsg('error', 'Failed to load bookings');
    } finally {
      setBookingsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (activeTab === 'mybookings') fetchMyBookings();
  }, [activeTab, fetchMyBookings]);

  // Search schedules
  const handleSearch = async (e) => {
    e.preventDefault();
    setSearchLoading(true);
    setError('');
    setSearchDone(false);
    setSelectedSchedule(null);
    setSeatMap([]);
    setSelectedSeat(null);
    setRoutePlan(null);
    try {
      const params = new URLSearchParams();
      if (searchForm.from) params.append('from', searchForm.from);
      if (searchForm.to) params.append('to', searchForm.to);
      if (searchForm.date) params.append('date', searchForm.date);
      const res = await api.get(`/public/schedules?${params}`);
      setSchedules(res.data);
      setSearchDone(true);
    } catch (err) {
      showMsg('error', 'Failed to search schedules');
    } finally {
      setSearchLoading(false);
    }
  };

  // A*-powered fallback: no direct schedule exists, so ask the backend
  // whether a multi-leg journey (via other cities/agencies) connects them.
  const handleFindRoute = async () => {
    if (!searchForm.from || !searchForm.to) return;
    setRoutePlanLoading(true);
    setRoutePlan(null);
    try {
      const res = await api.get('/public/route-plan', { params: { from: searchForm.from, to: searchForm.to } });
      setRoutePlan(res.data);
    } catch (err) {
      showMsg('error', 'Failed to plan a route');
    } finally {
      setRoutePlanLoading(false);
    }
  };

  // Select a schedule → load seat map
  const handleSelectSchedule = async (schedule) => {
    setSelectedSchedule(schedule);
    setSelectedSeat(null);
    setSeatLoading(true);
    setError('');
    try {
      const res = await api.get(`/passenger/bookings/schedule/${schedule._id}/seats`);
      const { bookedSeats, totalSeats } = res.data;
      const map = [];
      for (let i = 1; i <= totalSeats; i++) {
        map.push({ number: i, isBooked: bookedSeats.includes(i) });
      }
      setSeatMap(map);
    } catch (err) {
      showMsg('error', 'Failed to load seat map');
    } finally {
      setSeatLoading(false);
    }
  };

  // Book a seat
  const handleBook = async () => {
    if (!selectedSeat || !selectedSchedule) return;
    setSeatLoading(true);
    setError('');
    setSuccess('');
    try {
      await api.post('/passenger/bookings', {
        scheduleId: selectedSchedule._id,
        seatNumber: selectedSeat,
        travelerName: travelerForm.travelerName.trim() || undefined,
        travelerAge: travelerForm.travelerAge || undefined,
        travelerGender: travelerForm.travelerGender || undefined,
        specialRequests: travelerForm.specialRequests.trim() || undefined,
      });
      showMsg('success', `Seat ${selectedSeat} booked successfully! 🎉`);
      setSelectedSeat(null);
      setTravelerForm({ travelerName: '', travelerAge: '', travelerGender: '', specialRequests: '' });
      const res = await api.get(`/passenger/bookings/schedule/${selectedSchedule._id}/seats`);
      const { bookedSeats, totalSeats } = res.data;
      const map = [];
      for (let i = 1; i <= totalSeats; i++) {
        map.push({ number: i, isBooked: bookedSeats.includes(i) });
      }
      setSeatMap(map);
      setSchedules(prev => prev.map(s =>
        s._id === selectedSchedule._id ? { ...s, availableSeats: s.availableSeats - 1 } : s
      ));
      setSelectedSchedule(prev => prev ? { ...prev, availableSeats: prev.availableSeats - 1 } : prev);
    } catch (err) {
      showMsg('error', err.response?.data?.message || 'Booking failed');
    } finally {
      setSeatLoading(false);
    }
  };

  // Cancel a booking
  const handleCancelBooking = async (bookingId) => {
    if (!window.confirm('Cancel this booking?')) return;
    try {
      await api.put(`/passenger/bookings/${bookingId}/cancel`);
      showMsg('success', 'Booking cancelled successfully.');
      fetchMyBookings();
    } catch (err) {
      showMsg('error', err.response?.data?.message || 'Failed to cancel booking');
    }
  };

  // Toggle booking detail expand
  const toggleExpand = (bookingId) => {
    setExpandedBookingId(prev => prev === bookingId ? null : bookingId);
  };

  return (
    <div style={{ background: 'var(--mist)', minHeight: '85vh' }}>
      <div className="dash-header">
        <div className="container">
          <span className="mono" style={{ fontSize: '0.72rem', letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--marigold)' }}>Passenger console</span>
          <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 'clamp(1.5rem, 3vw, 2rem)', margin: '0.5rem 0 0.4rem' }}>
            Book bus tickets
          </h1>
          <p style={{ color: '#b7bcda', margin: 0 }}>
            Welcome back, {user?.name}. Search routes, pick your seat, and confirm your ticket.
          </p>
        </div>
      </div>

      <div className="container" style={{ padding: '2rem 1.5rem 3rem' }}>
        {user?.verificationStatus === 'pending' && (
          <div className="alert alert-info" style={{ marginBottom: '1.25rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <span className="badge badge-marigold">Pending</span>
            Your account is still being reviewed — you can browse and book in the meantime.
          </div>
        )}

        {error && <div style={alertStyle('error')}>{error}</div>}
        {success && <div style={alertStyle('success')}>{success}</div>}

        {/* Tabs */}
        <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.75rem' }}>
          {[['search', '🔍 Search & book'], ['mybookings', '🎫 My bookings']].map(([key, label]) => (
            <button key={key} onClick={() => setActiveTab(key)} className={`btn ${activeTab === key ? 'btn-dark' : 'btn-outline'}`}>
              {label}
            </button>
          ))}
        </div>

      {/* ─── SEARCH TAB ─── */}
      {activeTab === 'search' && (
        <div>
          <form onSubmit={handleSearch} style={formCard}>
            <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', alignItems: 'flex-end' }}>
              <div style={{ flex: 1, minWidth: '160px', position: 'relative' }}>
                <CityAutocomplete
                  label="From"
                  placeholder="e.g. Katmandu (typos ok)"
                  value={searchForm.from}
                  onChange={(v) => setSearchForm(p => ({ ...p, from: v }))}
                />
              </div>
              <div style={{ flex: 1, minWidth: '160px', position: 'relative' }}>
                <CityAutocomplete
                  label="To"
                  placeholder="e.g. Pokhraa (typos ok)"
                  value={searchForm.to}
                  onChange={(v) => setSearchForm(p => ({ ...p, to: v }))}
                />
              </div>
              <div style={{ flex: 1, minWidth: '140px' }}>
                <label style={labelStyle}>Travel Date</label>
                <input type="date" value={searchForm.date}
                  onChange={e => setSearchForm(p => ({ ...p, date: e.target.value }))}
                  style={inputStyle} />
              </div>
              <button type="submit" disabled={searchLoading} className="btn btn-primary">
                {searchLoading ? 'Searching...' : '🔍 Search'}
              </button>
            </div>
          </form>

          {searchDone && (
            <div>
              <h2 style={{ fontSize: '1.1rem', color: 'var(--ink)', marginBottom: '1rem' }}>
                {schedules.length === 0
                  ? 'No schedules found for your search.'
                  : `${schedules.length} schedule${schedules.length !== 1 ? 's' : ''} found`}
              </h2>

              {schedules.length === 0 && searchForm.from && searchForm.to && (
                <div className="card card-pad" style={{ marginBottom: '1.5rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem' }}>
                    <div>
                      <p style={{ margin: 0, fontWeight: 600 }}>No direct bus — but a connection might exist</p>
                      <p style={{ margin: '0.25rem 0 0', fontSize: '0.85rem', color: 'var(--slate)' }}>
                        Run our A* route planner across every agency's routes to check for a multi-transfer journey.
                      </p>
                    </div>
                    <button onClick={handleFindRoute} disabled={routePlanLoading} className="btn btn-dark">
                      {routePlanLoading ? 'Searching network…' : '🧭 Find a route'}
                    </button>
                  </div>

                  {routePlan && (
                    <div style={{ marginTop: '1.25rem' }}>
                      {!routePlan.found ? (
                        <div className="alert alert-info">No connecting path exists between these cities in our current route network.</div>
                      ) : (
                        <>
                          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '1rem' }}>
                            <span className="badge badge-leaf">{routePlan.transfers === 0 ? 'Direct' : `${routePlan.transfers} transfer${routePlan.transfers > 1 ? 's' : ''}`}</span>
                            <span className="badge badge-slate mono">{routePlan.totalDistanceKm} km total</span>
                            {routePlan.totalDurationHours != null && (
                              <span className="badge badge-slate mono">{routePlan.totalDurationHours} hrs (scheduled)</span>
                            )}
                            <span className="badge badge-slate mono">A* explored {routePlan.nodesExplored} cities</span>
                          </div>

                          <MapView
                            legs={routePlan.legs.map(leg => ({
                              start: { lat: leg.startLat, lng: leg.startLng },
                              end: { lat: leg.endLat, lng: leg.endLng },
                            }))}
                            height={300}
                            actualDurationHours={routePlan.totalDurationHours}
                          />

                          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', marginTop: '1rem' }}>
                            {routePlan.legs.map((leg, i) => (
                              <div key={i} style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', fontSize: '0.9rem' }}>
                                <span className="badge badge-dark mono">Leg {i + 1}</span>
                                <span>{leg.startLocation} → {leg.endLocation}</span>
                                {leg.distanceKm && <span style={{ color: 'var(--slate-light)', fontSize: '0.8rem' }} className="mono">· {leg.distanceKm} km</span>}
                                {leg.durationHours && <span style={{ color: 'var(--slate-light)', fontSize: '0.8rem' }} className="mono">· {leg.durationHours} hrs</span>}
                              </div>
                            ))}
                          </div>
                          <p style={{ fontSize: '0.78rem', color: 'var(--slate-light)', marginTop: '0.75rem' }}>
                            This shows the journey is physically connected — you'd book each leg separately for now.
                          </p>
                        </>
                      )}
                    </div>
                  )}
                </div>
              )}

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))', gap: '1rem' }}>
                {schedules.map((sch, i) => (
                  <Reveal key={sch._id} delay={Math.min((i % 4) + 1, 4)} onClick={() => handleSelectSchedule(sch)}
                    className="ticket"
                    style={{
                      cursor: 'pointer',
                      outline: selectedSchedule?._id === sch._id ? '2px solid var(--midnight)' : 'none',
                    }}>
                    <div className="ticket-body">
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                        <strong style={{ color: 'var(--midnight)' }}>{sch.busId?.busNumber || 'Bus'}</strong>
                        {sch.availableSeats === 0 ? (
                          <span className="badge badge-sindoor">Full</span>
                        ) : (
                          <span className="badge badge-leaf">{sch.availableSeats} seats left</span>
                        )}
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', marginBottom: '0.3rem', flexWrap: 'wrap' }}>
                        <span style={{ fontSize: '0.85rem', color: 'var(--slate)', fontWeight: 600 }}>
                          {sch.busId?.agencyId?.businessName || 'Agency'}
                        </span>
                        {sch.busId?.agencyId?.verificationStatus === 'verified' && (
                          <span className="badge badge-leaf" style={{ fontSize: '0.6rem' }}>✓ Verified</span>
                        )}
                        <span className="badge badge-slate" style={{ fontSize: '0.6rem' }}>{sch.busId?.busType || 'Non-AC'}</span>
                      </div>
                      {sch.busId?.amenities?.length > 0 && (
                        <div style={{ display: 'flex', gap: '0.25rem', flexWrap: 'wrap', marginBottom: '0.4rem' }}>
                          {sch.busId.amenities.slice(0, 4).map(a => (
                            <span key={a} style={{ fontSize: '0.68rem', color: 'var(--slate-light)' }}>• {a}</span>
                          ))}
                        </div>
                      )}
                      <p style={{ margin: '0.15rem 0', fontWeight: 600, color: 'var(--ink)', fontSize: '0.95rem' }}>
                        📍 {sch.routeId?.startLocation} → {sch.routeId?.endLocation}
                      </p>
                      {sch.routeId?.intermediateStops?.length > 0 && (
                        <p style={{ margin: '0.15rem 0', color: 'var(--slate-light)', fontSize: '0.8rem' }}>
                          🛑 {sch.routeId.intermediateStops.join(' → ')}
                        </p>
                      )}
                      <p className="mono" style={{ margin: '0.15rem 0', color: 'var(--slate)', fontSize: '0.85rem' }}>
                        {new Date(sch.departureTime).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                        {' → '}
                        {new Date(sch.arrivalTime).toLocaleString([], { hour: '2-digit', minute: '2-digit' })}
                      </p>
                    </div>
                    <div className="ticket-stub">
                      <span style={{ fontSize: '0.7rem', color: '#b7bcda', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Fare</span>
                      <span className="mono" style={{ fontSize: '1.2rem', fontWeight: 600 }}>Rs {sch.pricePerSeat}</span>
                    </div>
                  </Reveal>
                ))}
              </div>
            </div>
          )}

          {/* Seat map */}
          {selectedSchedule && (
            <div style={{ marginTop: '2rem', backgroundColor: 'white', border: '1px solid var(--line)', borderRadius: '10px', padding: '1.5rem' }}>
              <h2 style={{ color: 'var(--midnight)', marginTop: 0 }}>Select Your Seat</h2>
              <div style={{ display: 'flex', gap: '2rem', flexWrap: 'wrap', marginBottom: '1.5rem' }}>
                <div>
                  <p style={infoText}><strong>Bus:</strong> {selectedSchedule.busId?.busNumber} <span style={{ color: 'var(--slate-light)' }}>({selectedSchedule.busId?.busType || 'Non-AC'})</span></p>
                  <p style={infoText}><strong>Route:</strong> {selectedSchedule.routeId?.startLocation} → {selectedSchedule.routeId?.endLocation}</p>
                  {selectedSchedule.routeId?.intermediateStops?.length > 0 && (
                    <p style={infoText}><strong>Stops:</strong> {selectedSchedule.routeId.intermediateStops.join(' → ')}</p>
                  )}
                  {selectedSchedule.busId?.amenities?.length > 0 && (
                    <p style={infoText}><strong>Amenities:</strong> {selectedSchedule.busId.amenities.join(', ')}</p>
                  )}
                </div>
                <div>
                  <p style={infoText}><strong>Departs:</strong> {new Date(selectedSchedule.departureTime).toLocaleString()}</p>
                  <p style={infoText}><strong>Arrives:</strong> {new Date(selectedSchedule.arrivalTime).toLocaleString()}</p>
                  <p style={infoText}><strong>Price:</strong> Rs. {selectedSchedule.pricePerSeat} per seat</p>
                </div>
              </div>

              {selectedSchedule.busId?.agencyId && (
                <div style={{ background: 'var(--mist)', border: '1px solid var(--line)', borderRadius: 'var(--radius-md)', padding: '1rem 1.25rem', marginBottom: '1.5rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap', marginBottom: selectedSchedule.busId.agencyId.description ? '0.5rem' : 0 }}>
                    <strong style={{ color: 'var(--midnight)' }}>{selectedSchedule.busId.agencyId.businessName}</strong>
                    {selectedSchedule.busId.agencyId.verificationStatus === 'verified' && (
                      <span className="badge badge-leaf" style={{ fontSize: '0.62rem' }}>✓ Verified agency</span>
                    )}
                    {selectedSchedule.busId.agencyId.establishedYear && (
                      <span style={{ fontSize: '0.8rem', color: 'var(--slate-light)' }}>· Operating since {selectedSchedule.busId.agencyId.establishedYear}</span>
                    )}
                  </div>
                  {selectedSchedule.busId.agencyId.description && (
                    <p style={{ margin: 0, fontSize: '0.86rem', color: 'var(--slate)', lineHeight: 1.5 }}>
                      {selectedSchedule.busId.agencyId.description}
                    </p>
                  )}
                </div>
              )}

              {(selectedSchedule.routeId?.startLat != null && selectedSchedule.routeId?.endLat != null) && (
                <div style={{ marginBottom: '1.5rem' }}>
                  <MapView
                    legs={[{
                      start: { lat: selectedSchedule.routeId.startLat, lng: selectedSchedule.routeId.startLng },
                      end: { lat: selectedSchedule.routeId.endLat, lng: selectedSchedule.routeId.endLng },
                    }]}
                    height={280}
                    actualDurationHours={
                      Math.round(
                        (new Date(selectedSchedule.arrivalTime) - new Date(selectedSchedule.departureTime)) / 36e5 * 10
                      ) / 10
                    }
                  />
                </div>
              )}

              {/* Legend */}
              <div style={{ display: 'flex', gap: '1.5rem', marginBottom: '1rem', flexWrap: 'wrap' }}>
                {[
                  { color: 'var(--mist)', border: 'var(--line-strong)', label: 'Available', textColor: 'var(--ink)' },
                  { color: 'var(--midnight)', border: 'var(--midnight)', label: 'Selected', textColor: 'white' },
                  { color: 'var(--sindoor)', border: 'var(--sindoor)', label: 'Booked', textColor: 'white' },
                ].map(item => (
                  <div key={item.label} style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.85rem' }}>
                    <div style={{ width: '22px', height: '22px', backgroundColor: item.color, border: `2px solid ${item.border}`, borderRadius: '50%' }} />
                    {item.label}
                  </div>
                ))}
              </div>

              {seatLoading ? <p style={{ color: 'var(--slate)' }}>Loading seat map...</p> : (
                <>
                  <div style={{ backgroundColor: 'var(--mist)', borderRadius: 'var(--radius-md)', padding: '1.5rem', border: '1px solid var(--line)', maxWidth: '480px' }}>
                    <div style={{ textAlign: 'center', marginBottom: '0.75rem', fontSize: '0.8rem', color: 'var(--slate-light)' }}>🪟 DOOR | DRIVER</div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 40px)', gap: '6px', justifyContent: 'center' }}>
                      {seatMap.map(seat => (
                        <button key={seat.number}
                          onClick={() => !seat.isBooked && setSelectedSeat(seat.number)}
                          disabled={seat.isBooked}
                          title={seat.isBooked ? 'Booked' : `Seat ${seat.number}`}
                          className="seat-btn"
                          style={{
                            width: '40px', height: '40px',
                            border: `2px solid ${seat.isBooked ? 'var(--sindoor)' : selectedSeat === seat.number ? 'var(--midnight)' : 'var(--line-strong)'}`,
                            borderRadius: 'var(--radius-sm)',
                            backgroundColor: seat.isBooked ? 'var(--sindoor)' : selectedSeat === seat.number ? 'var(--midnight)' : 'var(--paper)',
                            color: seat.isBooked || selectedSeat === seat.number ? 'white' : 'var(--ink)',
                            fontSize: '0.8rem', fontWeight: 600,
                            cursor: seat.isBooked ? 'not-allowed' : 'pointer',
                          }}>
                          {seat.number}
                        </button>
                      ))}
                    </div>
                  </div>

                  {selectedSeat && (
                    <div className="fade-in-up card card-pad" style={{ marginTop: '1.25rem', maxWidth: '480px' }}>
                      <p style={{ margin: '0 0 1rem', fontWeight: 600 }}>
                        Seat <span className="mono">{selectedSeat}</span> — Rs. {selectedSchedule.pricePerSeat}
                      </p>
                      <p style={{ fontSize: '0.8rem', color: 'var(--slate)', marginBottom: '0.75rem' }}>
                        Booking for yourself? Leave this blank. Booking for someone else? Fill in their details.
                      </p>
                      <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap', marginBottom: '0.6rem' }}>
                        <input type="text" placeholder="Traveler's full name (optional)" value={travelerForm.travelerName}
                          onChange={e => setTravelerForm(p => ({ ...p, travelerName: e.target.value }))}
                          className="input" style={{ flex: '1 1 180px' }} />
                        <input type="number" placeholder="Age" min="0" max="120" value={travelerForm.travelerAge}
                          onChange={e => setTravelerForm(p => ({ ...p, travelerAge: e.target.value }))}
                          className="input" style={{ width: '90px' }} />
                        <select value={travelerForm.travelerGender}
                          onChange={e => setTravelerForm(p => ({ ...p, travelerGender: e.target.value }))}
                          className="input" style={{ width: '130px' }}>
                          <option value="">Gender</option>
                          <option value="male">Male</option>
                          <option value="female">Female</option>
                          <option value="other">Other</option>
                        </select>
                      </div>
                      <input type="text" placeholder="Special requests (optional) — e.g. wheelchair access, extra luggage" value={travelerForm.specialRequests}
                        onChange={e => setTravelerForm(p => ({ ...p, specialRequests: e.target.value.slice(0, 300) }))}
                        className="input" style={{ marginBottom: '1rem' }} />
                      <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
                        <button onClick={handleBook} disabled={seatLoading} style={{
                          padding: '0.6rem 1.5rem', backgroundColor: seatLoading ? 'var(--slate-light)' : 'var(--midnight)',
                          color: 'white', border: 'none', borderRadius: 'var(--radius-sm)', fontWeight: 600, cursor: seatLoading ? 'not-allowed' : 'pointer',
                        }}>
                          {seatLoading ? 'Booking...' : 'Confirm Booking'}
                        </button>
                      <button onClick={() => setSelectedSeat(null)} style={{
                        padding: '0.6rem 1rem', backgroundColor: 'transparent',
                        color: 'var(--slate)', border: '1px solid var(--line-strong)', borderRadius: 'var(--radius-sm)', cursor: 'pointer',
                      }}>Cancel</button>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      )}

      {/* ─── MY BOOKINGS TAB ─── */}
      {activeTab === 'mybookings' && (
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
            <h2 style={{ margin: 0, fontSize: '1.1rem', color: 'var(--ink)' }}>My Bookings</h2>
            <button onClick={fetchMyBookings} style={refreshBtn}>↻ Refresh</button>
          </div>

          {bookingsLoading && <p style={{ color: 'var(--slate)' }}>Loading bookings...</p>}

          {!bookingsLoading && myBookings.length === 0 && (
            <div style={{ textAlign: 'center', padding: '3rem', backgroundColor: 'var(--mist)', border: '2px dashed var(--line)', borderRadius: '8px', color: 'var(--slate-light)' }}>
              You have no bookings yet. Search for a route and book your first ticket!
            </div>
          )}

          {!bookingsLoading && myBookings.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {myBookings.map((booking, i) => {
                const sch = booking.scheduleId;
                const isCancelled = booking.status === 'cancelled';
                const isExpanded = expandedBookingId === booking._id;

                return (
                  <Reveal key={booking._id} delay={Math.min((i % 4) + 1, 4)} style={{
                    backgroundColor: 'var(--paper)',
                    border: `1px solid ${isCancelled ? '#f3c6c3' : 'var(--line)'}`,
                    borderLeft: `4px solid ${isCancelled ? 'var(--sindoor)' : 'var(--midnight)'}`,
                    borderRadius: 'var(--radius-md)',
                    overflow: 'hidden',
                    boxShadow: 'var(--shadow-sm)',
                  }}>
                    {/* ── Booking summary row ── */}
                    <div style={{
                      padding: '1.25rem 1.5rem',
                      display: 'flex', justifyContent: 'space-between',
                      alignItems: 'flex-start', flexWrap: 'wrap', gap: '1rem',
                      opacity: isCancelled ? 0.85 : 1,
                    }}>
                      <div style={{ flex: 1 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '0.4rem', flexWrap: 'wrap' }}>
                          <strong style={{ fontSize: '1rem', color: 'var(--midnight)' }}>
                            Seat {booking.seatNumber}
                          </strong>
                          <span style={{
                            padding: '2px 10px', borderRadius: '12px', fontSize: '0.78rem', fontWeight: 600,
                            backgroundColor: isCancelled ? 'var(--sindoor-light)' : 'var(--leaf-light)',
                            color: isCancelled ? 'var(--sindoor)' : 'var(--leaf)',
                          }}>{booking.status.toUpperCase()}</span>
                          {!isCancelled && (
                            <span style={{
                              padding: '2px 10px', borderRadius: '12px', fontSize: '0.78rem', fontWeight: 600,
                              backgroundColor: booking.paymentStatus === 'paid' ? 'var(--leaf-light)' : 'var(--marigold-light)',
                              color: booking.paymentStatus === 'paid' ? 'var(--leaf)' : 'var(--marigold-dark)',
                            }}>{booking.paymentStatus === 'paid' ? 'PAID' : 'UNPAID'}</span>
                          )}
                          {isCancelled && booking.cancelledBy === 'agency' && (
                            <span style={{ padding: '2px 8px', borderRadius: '12px', fontSize: '0.75rem', backgroundColor: 'var(--marigold-light)', color: 'var(--marigold-dark)', fontWeight: 600 }}>
                              Cancelled by Operator
                            </span>
                          )}
                        </div>

                        {sch ? (
                          <p style={{ margin: '0.1rem 0', color: 'var(--ink)', fontWeight: 500, fontSize: '0.95rem' }}>
                            📍 {sch.routeId?.startLocation} → {sch.routeId?.endLocation}
                          </p>
                        ) : (
                          <p style={{ color: 'var(--slate-light)', fontSize: '0.9rem', margin: '0.1rem 0' }}>
                            ⚠️ Schedule removed by operator
                          </p>
                        )}

                        {booking.travelerName && (
                          <p style={{ margin: '0.1rem 0', color: 'var(--slate)', fontSize: '0.82rem' }}>
                            🧑 Traveling: {booking.travelerName}
                            {booking.travelerAge && ` · ${booking.travelerAge}y`}
                            {booking.travelerGender && ` · ${booking.travelerGender}`}
                          </p>
                        )}

                        {sch && (
                          <p style={{ margin: '0.1rem 0', color: 'var(--slate)', fontSize: '0.88rem' }}>
                            🕐 {new Date(sch.departureTime).toLocaleString()} &nbsp;|&nbsp; Rs. {sch.pricePerSeat}
                          </p>
                        )}
                      </div>

                      <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
                        {!isCancelled && booking.paymentStatus !== 'paid' && (
                          <button onClick={() => setPayModalBooking(booking)} style={payNowBtn}>
                            💳 Pay Now
                          </button>
                        )}
                        <button onClick={() => toggleExpand(booking._id)} style={detailBtn(isExpanded)}>
                          {isExpanded ? 'Hide Details ▲' : 'View Details ▼'}
                        </button>
                        {!isCancelled && sch && (
                          <button onClick={() => handleCancelBooking(booking._id)} style={cancelBtnStyle}>
                            Cancel
                          </button>
                        )}
                      </div>
                    </div>

                    {/* ── Expanded detail panel ── */}
                    {isExpanded && (
                      <div style={{
                        borderTop: '1px solid var(--line)',
                        backgroundColor: 'var(--mist)',
                        padding: '1.25rem 1.5rem',
                      }}>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1.5rem' }}>

                          {/* Trip Details */}
                          <div>
                            <h4 style={detailSectionTitle}>🗺️ Trip Details</h4>
                            {sch ? (
                              <>
                                <DetailRow label="From" value={sch.routeId?.startLocation || '—'} />
                                <DetailRow label="To" value={sch.routeId?.endLocation || '—'} />
                                {sch.routeId?.intermediateStops?.length > 0 && (
                                  <DetailRow label="Stops" value={sch.routeId.intermediateStops.join(' → ')} />
                                )}
                                <DetailRow label="Departure" value={new Date(sch.departureTime).toLocaleString()} />
                                <DetailRow label="Arrival" value={new Date(sch.arrivalTime).toLocaleString()} />
                                <DetailRow label="Bus" value={sch.busId?.busNumber || '—'} />
                                {sch.busId?.busType && <DetailRow label="Bus Type" value={sch.busId.busType} />}
                                {sch.busId?.amenities?.length > 0 && (
                                  <DetailRow label="Amenities" value={sch.busId.amenities.join(', ')} />
                                )}
                                <DetailRow label="Seat" value={`Seat ${booking.seatNumber}`} />
                                <DetailRow label="Price Paid" value={`Rs. ${sch.pricePerSeat}`} />
                              </>
                            ) : (
                              <p style={{ color: 'var(--slate-light)', fontSize: '0.88rem' }}>Schedule no longer available</p>
                            )}
                          </div>

                          {/* Travel Agency */}
                          <div>
                            <h4 style={detailSectionTitle}>🏢 Travel Agency</h4>
                            {sch?.busId?.agencyId ? (
                              <>
                                <DetailRow label="Name" value={sch.busId.agencyId.businessName || '—'} />
                                {sch.busId.agencyId.verificationStatus === 'verified' && (
                                  <div style={{ margin: '0.2rem 0 0.4rem' }}>
                                    <span className="badge badge-leaf" style={{ fontSize: '0.62rem' }}>✓ Verified agency</span>
                                  </div>
                                )}
                                {sch.busId.agencyId.establishedYear && (
                                  <DetailRow label="Operating Since" value={sch.busId.agencyId.establishedYear} />
                                )}
                                {sch.busId.agencyId.phone && (
                                  <DetailRow label="Phone" value={
                                    <a href={`tel:${sch.busId.agencyId.phone}`} style={{ color: 'var(--midnight)' }}>
                                      {sch.busId.agencyId.phone}
                                    </a>
                                  } />
                                )}
                                {sch.busId.agencyId.email && (
                                  <DetailRow label="Email" value={
                                    <a href={`mailto:${sch.busId.agencyId.email}`} style={{ color: 'var(--midnight)' }}>
                                      {sch.busId.agencyId.email}
                                    </a>
                                  } />
                                )}
                                {sch.busId.agencyId.description && (
                                  <p style={{ margin: '0.5rem 0 0', fontSize: '0.82rem', color: 'var(--slate)', lineHeight: 1.5 }}>
                                    {sch.busId.agencyId.description}
                                  </p>
                                )}
                              </>
                            ) : (
                              <p style={{ color: 'var(--slate-light)', fontSize: '0.88rem' }}>Agency details unavailable</p>
                            )}
                          </div>

                          {/* Booking Details */}
                          <div>
                            <h4 style={detailSectionTitle}>🎫 Booking Details</h4>
                            <DetailRow label="Booking ID" value={booking._id} mono />
                            <DetailRow label="Booked On" value={new Date(booking.bookingTime).toLocaleString()} />
                            <DetailRow label="Status" value={booking.status.charAt(0).toUpperCase() + booking.status.slice(1)} />
                            <DetailRow label="Payment" value={booking.paymentStatus || 'unpaid'} />
                            {isCancelled && booking.cancelledBy && (
                              <DetailRow label="Cancelled By" value={booking.cancelledBy === 'agency' ? 'Operator' : 'You'} />
                            )}
                          </div>
                        </div>

                        {/* Cancellation reason */}
                        {isCancelled && booking.cancellationReason && (
                          <div style={{
                            marginTop: '1rem', padding: '0.75rem 1rem',
                            backgroundColor: 'var(--marigold-light)', borderRadius: '6px',
                            borderLeft: '3px solid var(--marigold-dark)', fontSize: '0.88rem', color: 'var(--ink)'
                          }}>
                            <strong>Cancellation Reason:</strong> {booking.cancellationReason}
                          </div>
                        )}
                      </div>
                    )}
                  </Reveal>
                );
              })}
            </div>
          )}
        </div>
      )}
      </div>

      {/* Pay Now — eSewa */}
      {payModalBooking && (
        <div
          style={{
            position: 'fixed', inset: 0, backgroundColor: 'rgba(22,26,61,0.55)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '1rem',
          }}
          onClick={() => { if (!payLoading) { setPayModalBooking(null); setPayError(''); } }}
        >
          <div className="card card-pad" style={{ width: '100%', maxWidth: '380px', textAlign: 'center' }} onClick={(e) => e.stopPropagation()}>
            <h3 style={{ marginBottom: '0.5rem' }}>Pay for Seat {payModalBooking.seatNumber}</h3>
            <p style={{ fontSize: '1.6rem', fontWeight: 700, margin: '0.25rem 0 0.75rem' }}>
              Rs. {payModalBooking.scheduleId?.pricePerSeat ?? '—'}
            </p>
            <p style={{ color: 'var(--slate)', fontSize: '0.88rem', lineHeight: 1.6, marginBottom: '1.25rem' }}>
              You'll be taken to eSewa to complete the payment securely, then brought back here.
            </p>
            {payError && (
              <p style={{ color: '#b3261e', fontSize: '0.85rem', marginBottom: '1rem' }}>{payError}</p>
            )}
            <button className="btn btn-dark btn-block" disabled={payLoading} onClick={handlePayWithEsewa}>
              {payLoading ? 'Redirecting to eSewa…' : 'Pay with eSewa'}
            </button>
            <button className="btn btn-block" style={{ marginTop: '0.5rem' }} disabled={payLoading}
              onClick={() => { setPayModalBooking(null); setPayError(''); }}>
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

// ── Sub-components ────────────────────────────────────────────────────────────

const DetailRow = ({ label, value, mono }) => (
  <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '0.35rem', alignItems: 'flex-start' }}>
    <span style={{ color: 'var(--slate-light)', fontSize: '0.82rem', minWidth: '90px', flexShrink: 0 }}>{label}:</span>
    <span style={{ color: 'var(--ink)', fontSize: '0.88rem', fontFamily: mono ? 'monospace' : 'inherit', overflowWrap: 'anywhere' }}>{value}</span>
  </div>
);

// ── Shared styles ─────────────────────────────────────────────────────────────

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
  fontWeight: active ? 700 : 500, cursor: 'pointer', fontSize: '0.95rem',
});

const formCard = {
  backgroundColor: 'white', border: '1px solid var(--line)',
  borderRadius: '8px', padding: '1.5rem', marginBottom: '2rem',
};

const labelStyle = { display: 'block', marginBottom: '0.35rem', fontWeight: 500, fontSize: '0.85rem', color: 'var(--slate)' };

const inputStyle = {
  width: '100%', padding: '0.6rem 0.8rem',
  border: '1px solid var(--line-strong)', borderRadius: '5px', fontSize: '0.95rem',
};

const searchBtn = (loading) => ({
  padding: '0.6rem 1.4rem', backgroundColor: loading ? 'var(--slate-light)' : 'var(--midnight)',
  color: 'white', border: 'none', borderRadius: '5px',
  cursor: loading ? 'not-allowed' : 'pointer', fontWeight: 600, whiteSpace: 'nowrap',
  height: 'fit-content',
});

const infoText = { margin: '0 0 0.25rem', color: 'var(--slate)', fontSize: '0.88rem' };

const refreshBtn = {
  padding: '0.4rem 0.9rem', backgroundColor: 'white',
  border: '1px solid var(--line-strong)', borderRadius: '5px', cursor: 'pointer', fontSize: '0.85rem',
};

const detailBtn = (active) => ({
  padding: '0.4rem 0.9rem', fontSize: '0.82rem', fontWeight: 500,
  backgroundColor: active ? 'var(--marigold-light)' : 'white',
  color: active ? 'var(--midnight)' : 'var(--slate)',
  border: `1px solid ${active ? 'var(--midnight)' : 'var(--line-strong)'}`,
  borderRadius: '5px', cursor: 'pointer',
});

const cancelBtnStyle = {
  padding: '0.4rem 0.9rem', backgroundColor: 'var(--sindoor-light)',
  color: 'var(--sindoor)', border: '1px solid #f3c6c3',
  borderRadius: '5px', cursor: 'pointer', fontWeight: 600, fontSize: '0.85rem',
};

const payNowBtn = {
  padding: '0.4rem 0.9rem', backgroundColor: 'var(--midnight)',
  color: 'white', border: 'none',
  borderRadius: '5px', cursor: 'pointer', fontWeight: 600, fontSize: '0.85rem',
};

const detailSectionTitle = {
  margin: '0 0 0.75rem', fontSize: '0.9rem', fontWeight: 700, color: 'var(--ink)'
};

export default PassengerDashboard;
