const express = require('express');
const router = express.Router();
const adminController = require('../controllers/adminController');
const authenticate = require('../middleware/auth');
const role = require('../middleware/role');

router.use(authenticate, role('admin'));

router.get('/stats', adminController.getStats);
router.get('/users', adminController.listUsers);
router.patch('/users/:id/verify', adminController.verifyUser);
router.patch('/users/:id/reject', adminController.rejectUser);
router.patch('/users/:id/reset', adminController.resetUser);

module.exports = router;
