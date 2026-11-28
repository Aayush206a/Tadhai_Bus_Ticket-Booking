const express = require('express');
const router = express.Router();
const authenticate = require('../middleware/auth');
const role = require('../middleware/role');
const c = require('../controllers/agencyBookingController');

router.post('/walk-in', authenticate, role('agency'), c.createWalkIn);
router.patch('/:id/payment', authenticate, role('agency'), c.updatePayment);
router.delete('/:id', authenticate, role('agency'), c.cancelWalkIn);

module.exports = router;
