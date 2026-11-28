const User = require('../models/User');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');

// Helper to generate token with all needed fields
const generateToken = (user) => {
  return jwt.sign(
    {
      userId: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      verificationStatus: user.verificationStatus
    },
    process.env.JWT_SECRET,
    { expiresIn: '7d' }
  );
};

// Register
exports.register = async (req, res) => {
  try {
    const { name, email, phone, password, role, businessName, licenseReference } = req.body;

    // Validate required fields
    if (!name || !email || !phone || !password || !role) {
      return res.status(400).json({ message: 'All fields are required' });
    }

    // 'admin' accounts are never created through public registration
    if (!['agency', 'passenger'].includes(role)) {
      return res.status(400).json({ message: 'Invalid role' });
    }

    if (role === 'agency' && !businessName) {
      return res.status(400).json({ message: 'Business name is required for agencies' });
    }

    // Check if user already exists
    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(400).json({ message: 'User already exists with this email' });
    }

    // Create new user — starts as 'pending' until an admin reviews the account
    const user = new User({
      name,
      email,
      phone,
      password,
      role,
      businessName: role === 'agency' ? businessName : undefined,
      licenseReference: role === 'agency' ? (licenseReference || undefined) : undefined
    });

    await user.save();

    const token = generateToken(user);

    res.status(201).json({
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        verificationStatus: user.verificationStatus
      }
    });
  } catch (error) {
    console.error('Register error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

// Login
exports.login = async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ message: 'Email and password are required' });
    }

    const user = await User.findOne({ email });
    if (!user) {
      return res.status(400).json({ message: 'Invalid credentials' });
    }

    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      return res.status(400).json({ message: 'Invalid credentials' });
    }

    if (user.suspended || user.verificationStatus === 'rejected') {
      return res.status(403).json({ message: 'This account has been suspended. Contact support if you believe this is a mistake.' });
    }

    const token = generateToken(user);

    res.json({
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        verificationStatus: user.verificationStatus
      }
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

// Get current user (protected)
exports.getMe = async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select('-password');
    res.json(user);
  } catch (error) {
    console.error('GetMe error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

// Update the logged-in user's own profile. Deliberately narrow — only
// non-sensitive display fields, never role/verificationStatus/password
// through this endpoint (those have their own dedicated, more guarded paths).
exports.updateProfile = async (req, res) => {
  try {
    const { businessName, description, establishedYear, phone } = req.body;
    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ message: 'User not found' });

    if (businessName !== undefined && user.role === 'agency') user.businessName = businessName;
    if (description !== undefined) user.description = description.slice(0, 800);
    if (establishedYear !== undefined) {
      user.establishedYear = establishedYear === '' || establishedYear === null ? null : Number(establishedYear);
    }
    if (phone !== undefined) user.phone = phone;

    await user.save();
    const safeUser = await User.findById(user._id).select('-password');
    res.json(safeUser);
  } catch (error) {
    console.error('UpdateProfile error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};
