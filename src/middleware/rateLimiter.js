const rateLimit = require('express-rate-limit');

// General API rate limiter
const apiLimiter = rateLimit({
  windowMs: 1 * 60 * 1000, // 1 minute
  max: 60, // 60 requests per minute per IP
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests. Please try again later.' },
});

// Stricter limiter for OneMap proxy routes (routing, search)
const onemapLimiter = rateLimit({
  windowMs: 1 * 60 * 1000,
  max: 30, // 30 OneMap calls per minute per IP
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many map requests. Please slow down.' },
});

module.exports = { apiLimiter, onemapLimiter };
