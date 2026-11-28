const Booking = require('../models/Booking');
const Schedule = require('../models/Schedule');

/**
 * Race-safe seat reservation.
 *
 * Old approach: findOne(seat taken?) -> save(). Two simultaneous requests could
 * both pass the check and both save = double booking.
 *
 * Now the DATABASE is the referee:
 *  1. Each seat is inserted as its own Booking. A unique partial index on
 *     (scheduleId, seatNumber) where status = 'confirmed' makes MongoDB reject
 *     the second insert with error 11000 - no matter how requests interleave.
 *  2. availableSeats is decremented with one atomic conditional update
 *     ($inc guarded by availableSeats >= n), never read-modify-save.
 *  3. If anything fails part-way, every seat inserted by THIS call is rolled
 *     back, so a multi-seat request is all-or-nothing.
 *
 * Returns { ok: true, bookings } or { ok: false, status, message }.
 */
async function reserveSeats({ scheduleId, seats, buildFields }) {
  const created = [];

  const rollback = async () => {
    if (created.length) {
      await Booking.deleteMany({ _id: { $in: created.map(b => b._id) } });
    }
  };

  try {
    for (const seat of seats) {
      const doc = await Booking.create({ ...buildFields(seat), scheduleId, seatNumber: seat });
      created.push(doc);
    }
  } catch (err) {
    await rollback();
    if (err && err.code === 11000) {
      return { ok: false, status: 409, message: 'One or more selected seats were just booked by someone else. Please pick different seats.' };
    }
    throw err;
  }

  const updated = await Schedule.findOneAndUpdate(
    { _id: scheduleId, availableSeats: { $gte: seats.length } },
    { $inc: { availableSeats: -seats.length } },
    { new: true }
  );
  if (!updated) {
    await rollback();
    return { ok: false, status: 400, message: 'Not enough seats available on this schedule' };
  }

  return { ok: true, bookings: created };
}

/**
 * Cancel one confirmed booking and give the seat back, atomically.
 * Only the request that actually flips confirmed -> cancelled restores the
 * seat, so a double-click cannot restore it twice.
 */
async function cancelBookingAtomic(bookingId, { cancelledBy, reason }) {
  const booking = await Booking.findOneAndUpdate(
    { _id: bookingId, status: { $ne: 'cancelled' } },
    { $set: { status: 'cancelled', cancelledBy, cancellationReason: reason } },
    { new: true }
  );
  if (!booking) return null;
  await Schedule.updateOne({ _id: booking.scheduleId }, { $inc: { availableSeats: 1 } });
  return booking;
}

module.exports = { reserveSeats, cancelBookingAtomic };
