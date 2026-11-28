const Booking = require('../models/Booking');
const Schedule = require('../models/Schedule');
const Bus = require('../models/Bus');
const { reserveSeats, cancelBookingAtomic } = require('../utils/seatBooking');

// Create a new booking
exports.createBooking = async (req, res) => {
  try {
    const { scheduleId, seatNumber, travelerName, travelerAge, travelerGender, specialRequests } = req.body;

    if (!scheduleId || !seatNumber) {
      return res.status(400).json({ message: 'Schedule ID and seat number are required' });
    }

    const schedule = await Schedule.findById(scheduleId).populate('busId', 'totalSeats');
    if (!schedule) {
      return res.status(404).json({ message: 'Schedule not found' });
    }

    if (schedule.status !== 'active') {
      return res.status(400).json({ message: 'This schedule is not active' });
    }

    const totalSeats = schedule.busId.totalSeats;
    if (seatNumber < 1 || seatNumber > totalSeats) {
      return res.status(400).json({ message: `Invalid seat number. Must be between 1 and ${totalSeats}` });
    }

    if (schedule.availableSeats < 1) {
      return res.status(400).json({ message: 'No seats available on this schedule' });
    }

    // Race-safe: the unique index + atomic seat counter decide, not a prior read.
    const result = await reserveSeats({
      scheduleId,
      seats: [Number(seatNumber)],
      buildFields: () => ({
        passengerId: req.user.id,
        source: 'online',
        travelerName: travelerName?.trim() || null,
        travelerAge: travelerAge !== undefined && travelerAge !== '' ? Number(travelerAge) : null,
        travelerGender: travelerGender || null,
        specialRequests: specialRequests?.trim().slice(0, 300) || null,
      }),
    });
    if (!result.ok) {
      return res.status(result.status).json({ message: result.message });
    }
    const createdBooking = result.bookings[0];

    await createdBooking.populate({
      path: 'scheduleId',
      populate: [
        { path: 'busId', select: 'busNumber' },
        { path: 'routeId', select: 'startLocation endLocation' }
      ]
    });

    res.status(201).json(createdBooking);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};

// Get all bookings for the logged-in passenger
exports.getMyBookings = async (req, res) => {
  try {
    const bookings = await Booking.find({ passengerId: req.user.id })
      .populate({
        path: 'scheduleId',
        populate: [
          {
            path: 'busId',
            select: 'busNumber busType amenities agencyId',
            // Agency details shown to a passenger who holds a booking, including
            // business contact info so they can reach the operator about their trip.
            populate: {
              path: 'agencyId',
              select: 'businessName description establishedYear phone email verificationStatus'
            }
          },
          { path: 'routeId', select: 'startLocation endLocation intermediateStops' }
        ]
      })
      .sort({ bookingTime: -1 });

    res.json(bookings);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};

// Get booking by ID
exports.getBookingById = async (req, res) => {
  try {
    const booking = await Booking.findById(req.params.id)
      .populate({
        path: 'scheduleId',
        populate: [
          { path: 'busId', select: 'busNumber totalSeats' },
          { path: 'routeId', select: 'startLocation endLocation intermediateStops' }
        ]
      });

    if (!booking) {
      return res.status(404).json({ message: 'Booking not found' });
    }

    if (!booking.passengerId || booking.passengerId.toString() !== req.user.id.toString()) {
      return res.status(403).json({ message: 'Not authorized' });
    }

    res.json(booking);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};

// Cancel a booking
exports.cancelBooking = async (req, res) => {
  try {
    const booking = await Booking.findById(req.params.id);

    if (!booking) {
      return res.status(404).json({ message: 'Booking not found' });
    }

    if (!booking.passengerId || booking.passengerId.toString() !== req.user.id.toString()) {
      return res.status(403).json({ message: 'Not authorized' });
    }

    if (booking.status === 'cancelled') {
      return res.status(400).json({ message: 'Booking is already cancelled' });
    }

    const cancelled = await cancelBookingAtomic(booking._id, {
      cancelledBy: 'passenger',
      reason: 'Cancelled by passenger',
    });
    if (!cancelled) {
      return res.status(400).json({ message: 'Booking is already cancelled' });
    }

    res.json({ message: 'Booking cancelled successfully' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};

// Get seat map for a schedule (passenger use)
exports.getScheduleSeats = async (req, res) => {
  try {
    const schedule = await Schedule.findById(req.params.scheduleId)
      .populate('busId', 'totalSeats');

    if (!schedule) {
      return res.status(404).json({ message: 'Schedule not found' });
    }

    const bookings = await Booking.find({
      scheduleId: req.params.scheduleId,
      status: 'confirmed'
    }).select('seatNumber');

    const bookedSeats = bookings.map(b => b.seatNumber);
    const totalSeats = schedule.busId.totalSeats;

    res.json({ bookedSeats, totalSeats });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};

// Get bookings for a schedule (agency use)
exports.getScheduleBookings = async (req, res) => {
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
      .populate('passengerId', 'name email phone')
      .sort({ bookingTime: -1 });

    res.json(bookings);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};
