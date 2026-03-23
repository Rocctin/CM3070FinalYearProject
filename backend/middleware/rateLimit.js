const rateLimit = require('express-rate-limit');

const createRateLimitMessage = (retryAfter) => ({
  error: 'Too many requests. Please try again later.',
  retryAfter
});

// General API rate limiter
const generalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // 100 requests per window
  standardHeaders: true,
  legacyHeaders: false,
  message: createRateLimitMessage(15 * 60),
  keyGenerator: (req) => {
    return req.ip || req.headers['x-forwarded-for'] || 'unknown';
  }
});

// Stricter rate limiter for auth endpoints (login, register)
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10, // 10 attempts per window
  standardHeaders: true,
  legacyHeaders: false,
  message: createRateLimitMessage(15 * 60),
  keyGenerator: (req) => {
    return req.ip || req.headers['x-forwarded-for'] || 'unknown';
  },
  skipSuccessfulRequests: false
});

// Very strict limiter for registration (prevent account spam)
const registrationLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 5, // 5 registration attempts per hour
  standardHeaders: true,
  legacyHeaders: false,
  message: createRateLimitMessage(60 * 60),
  keyGenerator: (req) => {
    return req.ip || req.headers['x-forwarded-for'] || 'unknown';
  }
});

// Rate limiter for email verification resend
const emailResendLimiter = rateLimit({
  windowMs: 5 * 60 * 1000, // 5 minutes
  max: 3, // 3 resend attempts per 5 minutes
  standardHeaders: true,
  legacyHeaders: false,
  message: createRateLimitMessage(5 * 60),
  keyGenerator: (req) => {
    return req.ip || req.headers['x-forwarded-for'] || 'unknown';
  }
});

module.exports = {
  generalLimiter,
  authLimiter,
  registrationLimiter,
  emailResendLimiter
};
