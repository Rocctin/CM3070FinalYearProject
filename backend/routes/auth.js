const express = require('express');
const { body } = require('express-validator');
const router = express.Router();
const {
	register,
	login,
	verifyEmail,
	resendVerificationEmail,
	getCurrentUser
} = require('../controllers/authController');
const { authMiddleware } = require('../middleware/auth');
const { registrationValidation, handleValidationErrors } = require('../middleware/validation');
const { authLimiter, registrationLimiter, emailResendLimiter } = require('../middleware/rateLimit');

// Login validation
const loginValidation = [
	body('username')
		.trim()
		.notEmpty().withMessage('Username or email is required'),
	body('password')
		.notEmpty().withMessage('Password is required')
];

// Email verification validation
const verifyEmailValidation = [
	body('token')
		.optional(),
	// Also check query param in controller
];

// Verify email rate limiter
const verifyEmailLimiter = require('express-rate-limit').rateLimit({
	windowMs: 15 * 60 * 1000,
	max: 10,
	standardHeaders: true,
	legacyHeaders: false,
	message: { error: 'Too many verification attempts. Please try again later.' }
});

// Public routes with rate limiting and validation
router.post('/register', 
	registrationLimiter, 
	registrationValidation, 
	handleValidationErrors, 
	register
);
router.post('/login', 
	authLimiter, 
	loginValidation, 
	handleValidationErrors, 
	login
);
router.post('/verify-email', 
	verifyEmailLimiter, 
	verifyEmail
);
router.post('/resend-verification', emailResendLimiter, resendVerificationEmail);

// Protected routes(Only authenticated users can access 'routes')
router.get('/me', authMiddleware, getCurrentUser);

module.exports = router;
