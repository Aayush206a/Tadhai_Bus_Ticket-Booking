const Booking = require('../models/Booking');
const Schedule = require('../models/Schedule');
const { reserveSeats, cancelBookingAtomic } = require('../utils/seatBooking');

// Load a schedule and verify it belongs to the logged-in agency.
async function ownSchedule(scheduleId, agencyId) {
  const schedule = await Schedule.findById(scheduleId).populate('busId', 'totalSeats agencyId');
  if (!schedule) return { error: { status: 404, message: 'Schedule not found' } };
  if (!schedule.busId || schedule.busId.agencyId.toString() !== agencyId.toString()) {
    return { error: { status: 403, message: 'Not authorized' } };
  }
  return { schedule };
}

// POST /api/agency/bookings/walk-in
// Body: { scheduleId, seats: [1,2], customerName, customerPhone, paymentStatus?, travelerAge?, travelerGender?, notes? }
exports.createWalkIn = async (req, res) => {
  try {
    const { scheduleId, customerName, customerPhone, paymentStatus, notes } = req.body;
    const rawSeats = Array.isArray(req.body.seats) ? req.body.seats : [req.body.seatNumber];

    if (!scheduleId) return res.status(400).json({ message: 'Schedule is required' });
    if (!customerName || !customerName.trim()) return res.status(400).json({ message: 'Customer name is required' });
    if (!customerPhone || !customerPhone.trim()) return res.status(400).json({ message: 'Customer phone is required' });

    const seats = [...new Set(rawSeats.map(Number))];
    if (!seats.length || seats.some(n => !Number.isInteger(n))) {
      return res.status(400).json({ message: 'Select at least one valid seat' });
    }
    if (seats.length > 10) {
      return res.status(400).json({ message: 'You can book at most 10 seats at once' });
    }

    const pay = paymentStatus || 'unpaid';
    if (!['paid', 'unpaid'].includes(pay)) {
      return res.status(400).json({ message: 'Payment status must be paid or unpaid' });
    }

    const { schedule, error } = await ownSchedule(scheduleId, req.user.id);
    if (error) return res.status(error.status).json({ message: error.message });
    if (schedule.status !== 'active') {
      return res.status(400).json({ message: 'This schedule is not active' });
    }

    const total = schedule.busId.totalSeats;
    if (seats.some(n => n < 1 || n > total)) {
      return res.status(400).json({ message: `Seat numbers must be between 1 and ${total}` });
    }

    const name = customerName.trim();
    const phone = customerPhone.trim();
    const result = await reserveSeats({
      scheduleId,
      seats,
      buildFields: () => ({
        source: 'walk-in',
        passengerId: undefined,
        bookedByAgencyId: req.user.id,
        walkInName: name,
        walkInPhone: phone,
        travelerName: name,
        specialRequests: notes ? String(notes).trim().slice(0, 300) : null,
        paymentStatus: pay,
      }),
    });
    if (!result.ok) return res.status(result.status).json({ message: result.message });

    res.status(201).json({ message: `${seats.length} seat(s) booked`, bookings: result.bookings });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};

async function ownBooking(bookingId, agencyId) {
  const booking = await Booking.findById(bookingId);
  if (!booking) return { error: { status: 404, message: 'Booking not found' } };
  const { error } = await ownSchedule(booking.scheduleId, agencyId);
  if (error) return { error };
  return { booking };
}

// PATCH /api/agency/bookings/:id/payment   Body: { paymentStatus: 'paid'|'unpaid' }
exports.updatePayment = async (req, res) => {
  try {
    const { paymentStatus } = req.body;
    if (!['paid', 'unpaid'].includes(paymentStatus)) {
      return res.status(400).json({ message: 'Payment status must be paid or unpaid' });
    }
    const { booking, error } = await ownBooking(req.params.id, req.user.id);
    if (error) return res.status(error.status).json({ message: error.message });
    if (booking.status !== 'confirmed') {
      return res.status(400).json({ message: 'Only confirmed bookings can be updated' });
    }
    booking.paymentStatus = paymentStatus;
    booking.paymentMethod = paymentStatus === 'paid' ? 'cash' : null;
    await booking.save();
    res.json(booking);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};

// DELETE /api/agency/bookings/:id  — agency cancels a walk-in booking
exports.cancelWalkIn = async (req, res) => {
  try {
    const { booking, error } = await ownBooking(req.params.id, req.user.id);
    if (error) return res.status(error.status).json({ message: error.message });
    if (booking.source !== 'walk-in') {
      return res.status(400).json({ message: 'Only walk-in bookings can be cancelled by the agency' });
    }
    const cancelled = await cancelBookingAtomic(booking._id, {
      cancelledBy: 'agency',
      reason: 'Cancelled by agency',
    });
    if (!cancelled) return res.status(400).json({ message: 'Booking is already cancelled' });
    res.json({ message: 'Booking cancelled, seat released' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};
