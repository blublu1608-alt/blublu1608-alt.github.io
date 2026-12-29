const express = require('express');
const { authenticateRequest, requireRole } = require('../services/auth.service');

const router = express.Router();
router.use(authenticateRequest);

router.get('/buyer', requireRole('buyer'), (req, res) => {
  res.json({ success: true, dashboard: 'buyer', user: req.user });
});
router.get('/seller', requireRole('seller'), (req, res) => {
  res.json({ success: true, dashboard: 'seller', user: req.user });
});
router.get('/admin', requireRole('admin'), (req, res) => {
  res.json({ success: true, dashboard: 'admin', user: req.user });
});

module.exports = router;
