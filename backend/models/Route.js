const mongoose = require('mongoose');

const routeSchema = new mongoose.Schema({
  agencyId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  startLocation: {
    type: String,
    required: true
  },
  startLat: { type: Number, default: null },
  startLng: { type: Number, default: null },
  endLocation: {
    type: String,
    required: true
  },
  endLat: { type: Number, default: null },
  endLng: { type: Number, default: null },
  intermediateStops: [{
    type: String
  }],
  distanceKm: {
    type: Number
  },
  durationHours: {
    type: Number
  }
}, {
  timestamps: true
});

module.exports = mongoose.model('Route', routeSchema);