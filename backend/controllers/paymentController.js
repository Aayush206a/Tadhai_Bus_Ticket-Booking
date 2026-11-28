const crypto = require('crypto');
const Booking = require('../models/Booking');
const Payment = require('../models/Payment');
const esewa = require('../utils/esewa');

const frontendUrl = () => (process.env.FRONTEND_URL || 'http://localhost:5173').replace(/\/$/, '');

// POST /api/passenger/payments/esewa/initiate   { bookingId }
// Creates a payment attempt and returns the signed form fields for eSewa.
exports.initiateEsewa = async (req, res) => {
  try {
    const booking = await Booking.findById(req.body.bookingId).populate('scheduleId', 'pricePerSeat');
    if (!booking || !booking.passengerId || booking.passengerId.toString() !== req.user.id.toString()) {
      return res.status(404).json({ message: 'Booking not found' });
    }
    if (booking.status !== 'confirmed') {
      return res.status(400).json({ message: 'Only confirmed bookings can be paid' });
    }
    if (booking.paymentStatus === 'paid') {
      return res.status(400).json({ message: 'This booking is already paid' });
    }

    const amount = booking.scheduleId?.pricePerSeat;
    if (!(amount > 0)) {
      return res.status(400).json({ message: 'This trip has no payable price' });
    }

    // transaction_uuid: letters, digits and hyphens only (eSewa rule)
    const transactionUuid = `${booking._id}-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
    await Payment.create({
      bookingId: booking._id,
      passengerId: req.user.id,
      transactionUuid,
      amount,
    });

    res.json(esewa.buildPaymentForm({
      amount,
      transactionUuid,
      successUrl: `${frontendUrl()}/payment/success`,
      failureUrl: `${frontendUrl()}/payment/failure`,
    }));
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};

// POST /api/passenger/payments/esewa/verify   { data }   (data = Base64 from eSewa's redirect)
// Marks the booking paid only if: signature valid + eSewa status API says
// COMPLETE + amount matches what WE stored. Safe to call twice (idempotent).
exports.verifyEsewa = async (req, res) => {
  try {
    const payload = esewa.decodeResponse(req.body.data);
    if (!payload || !esewa.verifyResponseSignature(payload)) {
      return res.status(400).json({ message: 'Invalid payment response' });
    }

    const payment = await Payment.findOne({ transactionUuid: payload.transaction_uuid });
    if (!payment || payment.passengerId.toString() !== req.user.id.toString()) {
      return res.status(404).json({ message: 'Payment not found' });
    }
    if (payment.status === 'paid') {
      return res.json({ message: 'Payment already confirmed', bookingId: payment.bookingId, status: 'paid' });
    }

    if (payload.status !== 'COMPLETE' || esewa.toNumber(payload.total_amount) !== payment.amount) {
      await Payment.updateOne({ _id: payment._id, status: 'initiated' }, { status: 'failed' });
      return res.status(400).json({ message: 'Payment was not completed' });
    }

    // Independent confirmation straight from eSewa
    let remote;
    try {
      remote = await esewa.checkStatus({ transactionUuid: payment.transactionUuid, totalAmount: payment.amount });
    } catch (e) {
      console.error(e);
      return res.status(502).json({ message: 'Could not confirm with eSewa right now. Please refresh in a moment.' });
    }
    if (remote.status !== 'COMPLETE') {
      return res.status(400).json({ message: `eSewa reports status: ${remote.status || 'unknown'}` });
    }

    // Only the request that flips the row to paid updates the booking
    const updated = await Payment.findOneAndUpdate(
      { _id: payment._id, status: { $ne: 'paid' } },
      { status: 'paid', paidAt: new Date(), providerRef: payload.transaction_code || remote.ref_id || null },
      { new: true }
    );
    if (updated) {
      await Booking.updateOne(
        { _id: payment.bookingId },
        { paymentStatus: 'paid', paymentMethod: 'esewa' }
      );
    }
    res.json({ message: 'Payment successful', bookingId: payment.bookingId, status: 'paid' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};
