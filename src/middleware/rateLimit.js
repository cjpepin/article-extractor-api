const rateLimit = require('express-rate-limit');
const { AppError } = require('../services/errors');

function calculateRetryAfterSeconds(resetTime) {
  if (!resetTime) {
    return 60;
  }

  const resetMs = new Date(resetTime).getTime() - Date.now();
  return Math.max(1, Math.ceil(resetMs / 1000));
}

function buildHandler(defaultMessage) {
  return (req, res, next, options) => {
    const retryAfter = calculateRetryAfterSeconds(req.rateLimit?.resetTime);
    res.set('Retry-After', String(retryAfter));
    return next(
      new AppError(429, 'RATE_LIMITED', options.message || defaultMessage, {
        retry_after: retryAfter
      })
    );
  };
}

function createRateLimiter({ windowMs, max, message }) {
  return rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => req.apiKey || req.ip,
    handler: buildHandler(message)
  });
}

const minuteLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 30,
  message: 'Too many requests for this API key in the last minute'
});

const dayLimiter = createRateLimiter({
  windowMs: 24 * 60 * 60 * 1000,
  max: 1000,
  message: 'Too many requests for this API key in the last day'
});

module.exports = {
  minuteLimiter,
  dayLimiter
};
