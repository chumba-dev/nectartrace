const express = require('express');
const {
  cancelOrder,
  createOrder,
  listOrders,
  getOrder,
  updateOrderStatus,
  confirmOrderReceipt,
} = require('../controllers/orderController');
const {
  createReview,
  createOrderIssue,
  listOrderIssues,
  updateOrderIssue,
} = require('../controllers/marketplaceReviewController');
const {
  reportRateLimit,
  reviewWriteRateLimit,
} = require('../middleware/reviewRateLimit');
const {
  attachActiveMembershipForCooperativeStaff,
  authenticate,
  authorize,
  requireActiveCooperativeMembership,
} = require('../middleware/auth');

const router = express.Router();
router.use(authenticate);
router.post('/', authorize('BUYER'), createOrder);
router.get(
  '/',
  authorize('BUYER', 'COOPERATIVE_STAFF', 'ADMIN'),
  attachActiveMembershipForCooperativeStaff,
  listOrders
);
router.get(
  '/:id',
  authorize('BUYER', 'COOPERATIVE_STAFF', 'ADMIN'),
  attachActiveMembershipForCooperativeStaff,
  getOrder
);
router.get(
  '/:id/issues',
  authorize('BUYER', 'COOPERATIVE_STAFF', 'ADMIN'),
  attachActiveMembershipForCooperativeStaff,
  listOrderIssues
);
router.post('/:id/issues', authorize('BUYER'), reportRateLimit, createOrderIssue);
router.post('/:id/review', authorize('BUYER'), reviewWriteRateLimit, createReview);
router.put(
  '/issues/:issueId',
  authorize('COOPERATIVE_STAFF', 'ADMIN'),
  attachActiveMembershipForCooperativeStaff,
  updateOrderIssue
);
router.put(
  '/:id/status',
  authorize('COOPERATIVE_STAFF'),
  requireActiveCooperativeMembership,
  updateOrderStatus
);
router.post('/:id/cancel', authorize('BUYER'), cancelOrder);
router.post('/:id/confirm-receipt', authorize('BUYER'), confirmOrderReceipt);
router.put('/:id/confirm-receipt', authorize('BUYER'), confirmOrderReceipt);
module.exports = router;
