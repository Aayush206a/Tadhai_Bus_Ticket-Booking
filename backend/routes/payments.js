const express = require('express');
const router = express.Router();
const authenticate = require('../middleware/auth');
const role = require('../middleware/role');
const c = require('../controllers/paymentController');

router.post('/esewa/initiate', authenticate, role('passenger'), c.initiateEsewa);
router.post('/esewa/verify', authenticate, role('passenger'), c.verifyEsewa);

module.exports = router;
