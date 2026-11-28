const express = require('express');
const router = express.Router();
const Route = require('../models/Route');
const Schedule = require('../models/Schedule');
const User = require('../models/User');
const { fuzzyMatch, levenshteinDistance } = require('../utils/levenshtein');
const { findShortestPath } = require('../utils/astar');

// Get all routes (public)
router.get('/routes', async (req, res) => {
  try {
    const routes = await Route.find().select('startLocation endLocation intermediateStops');
    res.json(routes);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Search / get all schedules with optional filters (public)
// Location filters use fuzzy (typo-tolerant) matching via Levenshtein distance,
// so "Katmandu" still matches "Kathmandu".
router.get('/schedules', async (req, res) => {
  try {
    const { from, to, date } = req.query;

    let scheduleQuery = { status: 'active' };

    // Only ever surface trips from verified agencies to passengers —
    // this is where the admin verification step actually pays off.
    const verifiedAgencyIds = await User.find({ role: 'agency', verificationStatus: 'verified', suspended: false }).select('_id');
    const verifiedIdSet = new Set(verifiedAgencyIds.map(a => a._id.toString()));

    const schedules = await Schedule.find(scheduleQuery)
      .populate({
        path: 'busId',
        select: 'busNumber totalSeats busType amenities agencyId',
        populate: { path: 'agencyId', select: 'businessName description establishedYear verificationStatus' }
      })
      .populate('routeId', 'startLocation endLocation intermediateStops startLat startLng endLat endLng')
      .sort({ departureTime: 1 });

    let filtered = schedules.filter(s => s.busId && verifiedIdSet.has(s.busId.agencyId?._id?.toString()));

    // Filter by from location (fuzzy)
    if (from) {
      filtered = filtered.filter(s => fuzzyMatch(s.routeId?.startLocation, from));
    }

    // Filter by to location (fuzzy)
    if (to) {
      filtered = filtered.filter(s => fuzzyMatch(s.routeId?.endLocation, to));
    }

    // Filter by date
    if (date) {
      filtered = filtered.filter(s => {
        const schedDate = new Date(s.departureTime).toISOString().split('T')[0];
        return schedDate === date;
      });
    }

    // Rank closer typo-matches first (exact matches score 0 and sort to the top),
    // then fall back to the original departure-time ordering.
    if (from || to) {
      filtered = filtered
        .map((s, idx) => {
          const fromDist = from ? levenshteinDistance(s.routeId?.startLocation || '', from) : 0;
          const toDist = to ? levenshteinDistance(s.routeId?.endLocation || '', to) : 0;
          return { s, score: fromDist + toDist, idx };
        })
        .sort((a, b) => a.score - b.score || a.idx - b.idx)
        .map(x => x.s);
    }

    res.json(filtered);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

// City name autocomplete/suggestions (fuzzy) — used by the frontend search box
// to suggest the right city when the passenger is typing or mistypes one.
router.get('/cities/suggest', async (req, res) => {
  try {
    const { q } = req.query;
    if (!q || q.trim().length === 0) return res.json([]);

    const routes = await Route.find().select('startLocation endLocation intermediateStops');
    const citySet = new Set();
    routes.forEach(r => {
      if (r.startLocation) citySet.add(r.startLocation);
      if (r.endLocation) citySet.add(r.endLocation);
      (r.intermediateStops || []).forEach(s => citySet.add(s));
    });

    const suggestions = Array.from(citySet)
      .map(city => ({ city, distance: levenshteinDistance(city, q) }))
      .filter(c => c.distance <= Math.max(2, Math.ceil(q.length * 0.4)))
      .sort((a, b) => a.distance - b.distance)
      .slice(0, 6);

    res.json(suggestions);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Get single schedule by ID (public) - needed for passenger seat selection
router.get('/schedules/:id', async (req, res) => {
  try {
    const schedule = await Schedule.findById(req.params.id)
      .populate({
        path: 'busId',
        select: 'busNumber totalSeats busType amenities agencyId',
        populate: { path: 'agencyId', select: 'businessName description establishedYear verificationStatus' }
      })
      .populate('routeId', 'startLocation endLocation intermediateStops startLat startLng endLat endLng');

    if (!schedule) {
      return res.status(404).json({ message: 'Schedule not found' });
    }

    res.json(schedule);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Agency: get bookings for a schedule
const authenticate = require('../middleware/auth');
const role = require('../middleware/role');
const Booking = require('../models/Booking');
const Bus = require('../models/Bus');

router.get('/agency/schedules/:scheduleId/bookings', authenticate, role('agency'), async (req, res) => {
  try {
    const schedule = await Schedule.findById(req.params.scheduleId);
    if (!schedule) {
      return res.status(404).json({ message: 'Schedule not found' });
    }

    const bus = await Bus.findById(schedule.busId);
    if (!bus || bus.agencyId.toString() !== req.user.id.toString()) {
      return res.status(403).json({ message: 'Not authorized' });
    }

    const bookings = await Booking.find({
      scheduleId: req.params.scheduleId,
      status: 'confirmed'
    })
      .populate('passengerId', 'name email phone verificationStatus')
      .sort({ bookingTime: -1 });

    // Repeat-customer signal: how many total confirmed bookings this
    // passenger has made with ANY agency (cheap, no schema change needed).
    const passengerIds = [...new Set(bookings.map(b => b.passengerId?._id?.toString()).filter(Boolean))];
    const counts = await Promise.all(
      passengerIds.map(id => Booking.countDocuments({ passengerId: id, status: 'confirmed' }))
    );
    const countMap = Object.fromEntries(passengerIds.map((id, i) => [id, counts[i]]));

    const withHistory = bookings.map(b => ({
      ...b.toObject(),
      passengerBookingCount: b.passengerId ? (countMap[b.passengerId._id.toString()] || 1) : null,
    }));

    res.json(withHistory);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

// A*-powered multi-leg route planner: given a from/to city that may not
// have a direct schedule, find the shortest chain of routes connecting
// them (possibly across different agencies), using the A* search in
// utils/astar.js. This is the "does this journey exist at all, even with
// a transfer" question that plain city-to-city search can't answer.
router.get('/route-plan', async (req, res) => {
  try {
    const { from, to } = req.query;
    if (!from || !to) {
      return res.status(400).json({ message: 'from and to are required' });
    }

    const routes = await Route.find();
    const result = findShortestPath(routes, from, to);

    if (!result) {
      return res.json({ found: false, legs: [] });
    }

    const legs = result.path.map(route => ({
      routeId: route._id,
      startLocation: route.startLocation,
      startLat: route.startLat,
      startLng: route.startLng,
      endLocation: route.endLocation,
      endLat: route.endLat,
      endLng: route.endLng,
      distanceKm: route.distanceKm,
      durationHours: route.durationHours, // real, agency-entered — never guessed from road speed
    }));

    // Only sum a total duration if every leg actually has one — a partial
    // sum would look precise while quietly missing a whole leg's time.
    const totalDurationHours = legs.every(l => l.durationHours != null)
      ? Math.round(legs.reduce((sum, l) => sum + l.durationHours, 0) * 10) / 10
      : null;

    res.json({
      found: true,
      legs,
      totalDistanceKm: Math.round(result.totalDistanceKm * 10) / 10,
      totalDurationHours,
      transfers: legs.length - 1,
      nodesExplored: result.nodesExplored,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;
