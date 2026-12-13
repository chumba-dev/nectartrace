const express = require('express');
const { rateLimit } = require('express-rate-limit');
const {
  createBatch,
  listBatches,
  getBatch,
  verifyBatch,
  reportSuspiciousJar,
  getMyBatches,
  updateStatus,
  getBatchQR,
} = require('../controllers/batchController');
const {
  authenticate,
  authorize,
  requireActiveCooperativeMembership,
} = require('../middleware/auth');

const router = express.Router();
const suspiciousJarReportRateLimit = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many reports. Try again in an hour.' },
});

// Public routes
router.get('/', listBatches);
router.get(
  '/my',
  authenticate,
  authorize('COOPERATIVE_STAFF'),
  requireActiveCooperativeMembership,
  getMyBatches
);
router.get('/:batchId', getBatch);
router.get('/:batchId/verify', verifyBatch);
router.get('/:batchId/qr', getBatchQR);
router.post('/:batchId/reports', suspiciousJarReportRateLimit, reportSuspiciousJar);

// Protected routes
router.post(
  '/',
  authenticate,
  authorize('COOPERATIVE_STAFF'),
  requireActiveCooperativeMembership,
  createBatch
);
router.put(
  '/:batchId/status',
  authenticate,
  authorize('COOPERATIVE_STAFF'),
  requireActiveCooperativeMembership,
  updateStatus
);

module.exports = router;
