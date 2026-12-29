const express = require('express');
const rateLimit = require('express-rate-limit');
const controller = require('../controllers/auth.controller');
const { authenticateRequest } = require('../services/auth.service');

const router = express.Router();
const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: 'draft-7', legacyHeaders: false, message: { success: false, message: 'Too many attempts. Please try again later.' } });
const resetLimiter = rateLimit({ windowMs: 60 * 60 * 1000, limit: 5, standardHeaders: 'draft-7', legacyHeaders: false, message: { success: false, message: 'Too many password-reset attempts. Please try again later.' } });

router.post('/register', authLimiter, controller.register);
router.post('/login', authLimiter, controller.login);
router.post('/logout', authenticateRequest, controller.logout);
router.get('/me', authenticateRequest, controller.me);
router.post('/forgot-password', resetLimiter, controller.forgotPassword);
router.post('/reset-password', resetLimiter, controller.resetPassword);

module.exports = router;
