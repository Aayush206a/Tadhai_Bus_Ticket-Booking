const mongoose = require('mongoose');

// One row per payment attempt. A booking can have several attempts (e.g. the
// passenger closed the eSewa page, then tried again) but at most one succeeds.
const paymentSchema = new mongoose.Schema({
  bookingId: { type: mongoose.Schema.Types.ObjectId, ref: 'Booking', required: true, index: true },
  passengerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  provider: { type: String, enum: ['esewa'], default: 'esewa' },
  // Sent to eSewa as transaction_uuid; also how we find this row on the way back.
  transactionUuid: { type: String, required: true, unique: true },
  // Amount comes from the schedule on the SERVER - never from the browser.
  amount: { type: Number, required: true },
  status: { type: String, enum: ['initiated', 'paid', 'failed'], default: 'initiated' },
  // eSewa's own reference for the transaction (transaction_code / ref_id)
  providerRef: { type: String, default: null },
  paidAt: { type: Date, default: null },
}, { timestamps: true });

module.exports = mongoose.model('Payment', paymentSchema);
