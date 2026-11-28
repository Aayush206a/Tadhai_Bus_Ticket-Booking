const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true
  },
  email: {
    type: String,
    required: true,
    unique: true
  },
  phone: {
    type: String,
    required: true
  },
  password: {
    type: String,
    required: true
  },
  role: {
    type: String,
    enum: ['agency', 'passenger', 'admin'],
    required: true
  },
  businessName: {
    type: String,
    required: function() {
      return this.role === 'agency';
    }
  },
  // Public-facing agency profile — shown to passengers browsing schedules.
  description: {
    type: String,
    default: null,
    maxlength: 800
  },
  establishedYear: {
    type: Number,
    default: null
  },
  // Admin verification workflow — lets an admin confirm an account is a
  // genuine passenger / legitimate travel agency rather than spam.
  verificationStatus: {
    type: String,
    enum: ['pending', 'verified', 'rejected'],
    default: function() {
      return this.role === 'admin' ? 'verified' : 'pending';
    }
  },
  verificationNotes: {
    type: String,
    default: null
  },
  verifiedAt: {
    type: Date,
    default: null
  },
  verifiedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null
  },
  // Registration document/license reference agencies can supply for review
  // (e.g. a registration number or a link to a scanned document).
  licenseReference: {
    type: String,
    default: null
  },
  suspended: {
    type: Boolean,
    default: false
  }
}, {
  timestamps: true
});

// Hash password before saving
userSchema.pre('save', async function(next) {
  if (!this.isModified('password')) return next();
  this.password = await bcrypt.hash(this.password, 10);
  next();
});

// Compare password method
userSchema.methods.comparePassword = async function(candidatePassword) {
  return bcrypt.compare(candidatePassword, this.password);
};

module.exports = mongoose.model('User', userSchema);