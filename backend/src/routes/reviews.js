const express = require('express');
const {
  createReview,
  listMyReviews,
  replyToReview,
  reportReview,
  updateReview,
} = require('../controllers/marketplaceReviewController');
const {
  reportRateLimit,
  reviewWriteRateLimit,
} = require('../middleware/reviewRateLimit');
const {
  authenticate,
  authorize,
  requireActiveCooperativeMembership,
} = require('../middleware/auth');

const router = express.Router();

router.get('/mine', authenticate, authorize('BUYER'), listMyReviews);
router.post('/', authenticate, authorize('BUYER'), reviewWriteRateLimit, createReview);
router.patch(
  '/:id',
  authenticate,
  authorize('BUYER'),
  reviewWriteRateLimit,
  updateReview
);
router.put('/:id', authenticate, authorize('BUYER'), reviewWriteRateLimit, updateReview);
router.post('/:id/report', authenticate, reportRateLimit, reportReview);
router.post('/:id/reports', authenticate, reportRateLimit, reportReview);
router.post(
  '/:id/reply',
  authenticate,
  authorize('COOPERATIVE_STAFF'),
  requireActiveCooperativeMembership,
  reviewWriteRateLimit,
  replyToReview
);

module.exports = router;
