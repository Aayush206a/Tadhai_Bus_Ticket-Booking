const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');
const authenticate = require('../middleware/auth');

// Public routes
router.post('/register', authController.register);
router.post('/login', authController.login);

// Protected route - requires authentication
router.get('/me', authenticate, authController.getMe);
router.patch('/me', authenticate, authController.updateProfile);

module.exports = router;
