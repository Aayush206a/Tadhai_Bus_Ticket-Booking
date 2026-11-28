const User = require('../models/User');
const Bus = require('../models/Bus');
const Route = require('../models/Route');
const Schedule = require('../models/Schedule');
const Booking = require('../models/Booking');

// Free/disposable email domains commonly used for throwaway spam accounts.
const DISPOSABLE_DOMAINS = new Set([
  'mailinator.com', 'tempmail.com', 'guerrillamail.com', '10minutemail.com',
  'trashmail.com', 'yopmail.com', 'fakeinbox.com', 'throwawaymail.com'
]);

// Lightweight heuristic risk scoring to help a human admin prioritize review —
// this never auto-approves/auto-rejects, it just surfaces signals.
function computeRiskSignals(user) {
  const signals = [];
  const emailDomain = (user.email.split('@')[1] || '').toLowerCase();

  if (DISPOSABLE_DOMAINS.has(emailDomain)) {
    signals.push('Disposable email domain');
  }
  if (/^\d+$/.test(user.name.replace(/\s/g, ''))) {
    signals.push('Name is all numbers');
  }
  if (user.name.trim().split(/\s+/).length === 1 && user.name.length < 3) {
    signals.push('Very short single-word name');
  }
  if (user.role === 'agency' && (!user.businessName || user.businessName.trim().length < 2)) {
    signals.push('Missing/very short business name');
  }
  if (user.role === 'agency' && !user.licenseReference) {
    signals.push('No license/registration reference provided');
  }
  if (!/^[0-9+\-\s()]{7,}$/.test(user.phone || '')) {
    signals.push('Phone number looks malformed');
  }

  return signals;
}

// List accounts for review, optionally filtered by status/role
exports.listUsers = async (req, res) => {
  try {
    const { status, role } = req.query;
    const query = { role: { $ne: 'admin' } };
    if (status) query.verificationStatus = status;
    if (role) query.role = role;

    const users = await User.find(query).select('-password').sort({ createdAt: -1 });

    const withSignals = users.map(u => ({
      ...u.toObject(),
      riskSignals: computeRiskSignals(u)
    }));

    res.json(withSignals);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};

// Dashboard-style summary counts
exports.getStats = async (req, res) => {
  try {
    const [totalUsers, pending, verified, rejected, agencies, passengers, suspended] = await Promise.all([
      User.countDocuments({ role: { $ne: 'admin' } }),
      User.countDocuments({ verificationStatus: 'pending', role: { $ne: 'admin' } }),
      User.countDocuments({ verificationStatus: 'verified', role: { $ne: 'admin' } }),
      User.countDocuments({ verificationStatus: 'rejected', role: { $ne: 'admin' } }),
      User.countDocuments({ role: 'agency' }),
      User.countDocuments({ role: 'passenger' }),
      User.countDocuments({ suspended: true })
    ]);

    const [totalBuses, totalRoutes, totalSchedules, totalBookings] = await Promise.all([
      Bus.countDocuments(),
      Route.countDocuments(),
      Schedule.countDocuments(),
      Booking.countDocuments({ status: 'confirmed' })
    ]);

    res.json({
      totalUsers, pending, verified, rejected, agencies, passengers, suspended,
      totalBuses, totalRoutes, totalSchedules, totalBookings
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};

// Approve an account as genuine
exports.verifyUser = async (req, res) => {
  try {
    const { notes } = req.body;
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ message: 'User not found' });
    if (user.role === 'admin') return res.status(400).json({ message: 'Cannot modify admin accounts' });

    user.verificationStatus = 'verified';
    user.verificationNotes = notes || null;
    user.verifiedAt = new Date();
    user.verifiedBy = req.user.id;
    user.suspended = false;
    await user.save();

    res.json({ message: 'Account verified', user });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};

// Reject an account as spam/fraudulent — also suspends login
exports.rejectUser = async (req, res) => {
  try {
    const { notes } = req.body;
    if (!notes || notes.trim() === '') {
      return res.status(400).json({ message: 'A reason is required to reject an account' });
    }

    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ message: 'User not found' });
    if (user.role === 'admin') return res.status(400).json({ message: 'Cannot modify admin accounts' });

    user.verificationStatus = 'rejected';
    user.verificationNotes = notes.trim();
    user.verifiedAt = new Date();
    user.verifiedBy = req.user.id;
    user.suspended = true;
    await user.save();

    res.json({ message: 'Account rejected and suspended', user });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};

// Reset an account back to pending (undo)
exports.resetUser = async (req, res) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ message: 'User not found' });
    if (user.role === 'admin') return res.status(400).json({ message: 'Cannot modify admin accounts' });

    user.verificationStatus = 'pending';
    user.suspended = false;
    user.verificationNotes = null;
    user.verifiedAt = null;
    user.verifiedBy = null;
    await user.save();

    res.json({ message: 'Account reset to pending', user });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};
