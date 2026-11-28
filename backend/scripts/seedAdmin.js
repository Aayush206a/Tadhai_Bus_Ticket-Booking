// Run once to create the first admin account:
//   node scripts/seedAdmin.js
// Reads credentials from env vars (with sane defaults for local dev).
// Admin accounts can never be created through the public /register endpoint.
require('dotenv').config();
const mongoose = require('mongoose');
const User = require('../models/User');

const ADMIN_NAME = process.env.SEED_ADMIN_NAME || 'System Admin';
const ADMIN_EMAIL = process.env.SEED_ADMIN_EMAIL || 'admin@tadhai.com';
const ADMIN_PHONE = process.env.SEED_ADMIN_PHONE || '0000000000';
const ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD || 'ChangeMe123!';

(async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/tadhaibusbooking');

    const existing = await User.findOne({ email: ADMIN_EMAIL });
    if (existing) {
      console.log(`Admin already exists: ${ADMIN_EMAIL}`);
      process.exit(0);
    }

    const admin = new User({
      name: ADMIN_NAME,
      email: ADMIN_EMAIL,
      phone: ADMIN_PHONE,
      password: ADMIN_PASSWORD,
      role: 'admin',
      verificationStatus: 'verified'
    });

    await admin.save();
    console.log('✅ Admin account created:');
    console.log(`   email:    ${ADMIN_EMAIL}`);
    console.log(`   password: ${ADMIN_PASSWORD}`);
    console.log('   Change this password after first login.');
    process.exit(0);
  } catch (err) {
    console.error('Failed to seed admin:', err);
    process.exit(1);
  }
})();
