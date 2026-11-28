const mongoose = require('mongoose');

const bookingSchema = new mongoose.Schema({
  // Required for online bookings. Walk-in bookings (sold in person by the
  // agency) have no passenger account, so it's optional for those.
  passengerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: function() {
      return this.source !== 'walk-in';
    }
  },
  source: {
    type: String,
    enum: ['online', 'walk-in'],
    default: 'online'
  },
  // Walk-in customer details (no account exists for them)
  walkInName: { type: String, default: null },
  walkInPhone: { type: String, default: null },
  bookedByAgencyId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null
  },
  scheduleId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Schedule',
    required: true
  },
  seatNumber: {
    type: Number,
    required: true
  },
  // Traveler manifest info — who's actually riding this seat, which may
  // not be the account holder (booking on behalf of family/friends).
  // Defaults to the passenger's own account details if left blank.
  travelerName: {
    type: String,
    default: null
  },
  travelerAge: {
    type: Number,
    default: null
  },
  travelerGender: {
    type: String,
    enum: ['male', 'female', 'other', null],
    default: null
  },
  specialRequests: {
    type: String,
    default: null,
    maxlength: 300
  },
  bookingTime: {
    type: Date,
    default: Date.now
  },
  status: {
    type: String,
    enum: ['confirmed', 'cancelled', 'pending'],
    default: 'confirmed'
  },
  paymentStatus: {
    type: String,
    enum: ['paid', 'unpaid', 'refunded'],
    default: 'unpaid' // booking ≠ paid — payment is a separate step, added later
  },
  paymentMethod: { type: String, enum: ['esewa', 'cash', null], default: null },
  cancellationReason: {
    type: String,
    default: null
  },
  cancelledBy: {
    type: String,
    enum: ['passenger', 'agency',null],
    default: null
  }
}, {
  timestamps: true
});

// The real fix for double-booking: the database itself refuses a second
// *confirmed* booking for the same seat on the same schedule. Checking first
// and saving second isn't safe, because two requests can both pass the check
// before either saves. Cancelled bookings are excluded (partial index), so a
// cancelled seat can be booked again.
bookingSchema.index(
  { scheduleId: 1, seatNumber: 1 },
  { unique: true, partialFilterExpression: { status: 'confirmed' } }
);

const Booking = mongoose.model('Booking', bookingSchema);

// If old data already contains two confirmed bookings for one seat, MongoDB
// can't build the unique index. Surface that loudly instead of failing silently.
Booking.on('index', (err) => {
  if (err) {
    console.error(
      '⚠️  Booking unique-seat index could not be built (duplicate confirmed bookings for the same seat already exist?). ' +
      'Double-booking protection is NOT active until those are cleaned up:', err.message
    );
  }
});

module.exports = Booking;