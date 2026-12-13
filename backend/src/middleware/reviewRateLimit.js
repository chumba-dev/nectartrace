const { rateLimit } = require('express-rate-limit');

function createUserRateLimit(limit, message) {
  return rateLimit({
    windowMs: 60 * 60 * 1000,
    limit,
    keyGenerator: (req) => `user:${req.user.id}`,
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, message },
  });
}

const reviewWriteRateLimit = createUserRateLimit(
  10,
  'Too many review requests. Try again in an hour.'
);
const reportRateLimit = createUserRateLimit(
  5,
  'Too many reports. Try again in an hour.'
);

module.exports = { reportRateLimit, reviewWriteRateLimit };
