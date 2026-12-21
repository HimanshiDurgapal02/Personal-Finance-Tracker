const rateLimit = require('express-rate-limit');
const config = require('../config');

const baseOptions = {
  standardHeaders: true, // Draft-6 `RateLimit-*` headers
  legacyHeaders: false,
  validate: { xForwardedForHeader: false },
  message: {
    error: 'Too many requests',
    message: 'Rate limit exceeded. Please retry later.',
  },
};

/** Auth endpoints: 5 requests per 15 minutes (per assignment). */
const authLimiter = rateLimit({
  ...baseOptions,
  windowMs: config.rateLimit.auth.windowMs,
  limit: config.rateLimit.auth.limit,
  message: {
    error: 'Too many requests',
    message: 'Too many authentication attempts (max 5 per 15 minutes).',
  },
});

/** Transaction endpoints: 100 requests per hour (per assignment). */
const transactionLimiter = rateLimit({
  ...baseOptions,
  windowMs: config.rateLimit.transactions.windowMs,
  limit: config.rateLimit.transactions.limit,
  message: {
    error: 'Too many requests',
    message: 'Transaction rate limit exceeded (max 100 requests per hour).',
  },
});

/** Analytics endpoints: 50 requests per hour (per assignment). */
const analyticsLimiter = rateLimit({
  ...baseOptions,
  windowMs: config.rateLimit.analytics.windowMs,
  limit: config.rateLimit.analytics.limit,
  message: {
    error: 'Too many requests',
    message: 'Analytics rate limit exceeded (max 50 requests per hour).',
  },
});

/** General API safety net. */
const generalLimiter = rateLimit({
  ...baseOptions,
  windowMs: config.rateLimit.general.windowMs,
  limit: config.rateLimit.general.limit,
});

module.exports = { authLimiter, transactionLimiter, analyticsLimiter, generalLimiter };
