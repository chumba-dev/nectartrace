jest.mock('../src/controllers/batchController', () => ({
  createBatch: jest.fn((req, res) => res.json({ handler: 'createBatch' })),
  listBatches: jest.fn((req, res) => res.json({ handler: 'listBatches' })),
  getBatch: jest.fn((req, res) => res.json({ handler: 'getBatch' })),
  verifyBatch: jest.fn((req, res) => res.json({ handler: 'verifyBatch' })),
  reportSuspiciousJar: jest.fn((req, res) => res.status(201).json({ handler: 'reportSuspiciousJar' })),
  getMyBatches: jest.fn((req, res) => res.json({ handler: 'getMyBatches' })),
  updateStatus: jest.fn((req, res) => res.json({ handler: 'updateStatus' })),
  getBatchQR: jest.fn((req, res) => res.json({ handler: 'getBatchQR' })),
}));

jest.mock('../src/controllers/orderController', () => ({
  cancelOrder: jest.fn((req, res) => res.json({ handler: 'cancelOrder' })),
  createOrder: jest.fn((req, res) => res.status(201).json({ handler: 'createOrder' })),
  listOrders: jest.fn((req, res) => res.json({ handler: 'listOrders' })),
  listAdminOrders: jest.fn((req, res) => res.json({ handler: 'listAdminOrders' })),
  getOrder: jest.fn((req, res) => res.json({ handler: 'getOrder' })),
  updateOrderStatus: jest.fn((req, res) => res.json({ handler: 'updateOrderStatus' })),
  confirmOrderReceipt: jest.fn((req, res) => res.json({ handler: 'confirmOrderReceipt' })),
}));

jest.mock('../src/controllers/marketplaceReviewController', () => ({
  createOrderIssue: jest.fn((req, res) => res.status(201).json({ handler: 'createOrderIssue' })),
  createReview: jest.fn((req, res) => res.status(201).json({ handler: 'createReview' })),
  listAdminOrderIssues: jest.fn((req, res) => res.json({ handler: 'listAdminOrderIssues' })),
  listAdminReviewReports: jest.fn((req, res) => res.json({ handler: 'listAdminReviewReports' })),
  listFlaggedReviews: jest.fn((req, res) => res.json({ handler: 'listFlaggedReviews' })),
  listListingReviews: jest.fn((req, res) => res.json({ handler: 'listListingReviews' })),
  listMyReviews: jest.fn((req, res) => res.json({ handler: 'listMyReviews' })),
  listOrderIssues: jest.fn((req, res) => res.json({ handler: 'listOrderIssues' })),
  replyToReview: jest.fn((req, res) => res.status(201).json({ handler: 'replyToReview' })),
  reportReview: jest.fn((req, res) => res.status(201).json({ handler: 'reportReview' })),
  updateOrderIssue: jest.fn((req, res) => res.json({ handler: 'updateOrderIssue' })),
  updateReview: jest.fn((req, res) => res.json({ handler: 'updateReview' })),
  updateReviewStatus: jest.fn((req, res) => res.json({ handler: 'updateReviewStatus' })),
}));

jest.mock('../src/controllers/listingController', () => ({
  createListing: jest.fn((req, res) => res.status(201).json({ handler: 'createListing' })),
  getListing: jest.fn((req, res) => res.json({ handler: 'getListing' })),
  listListings: jest.fn((req, res) => res.json({ handler: 'listListings' })),
  updateListing: jest.fn((req, res) => res.json({ handler: 'updateListing' })),
}));

jest.mock('../src/controllers/harvestOfferController', () => ({
  acceptOffer: jest.fn((req, res) => res.json({ handler: 'acceptOffer' })),
  getMyOffer: jest.fn((req, res) => res.json({ handler: 'getMyOffer' })),
  listOffers: jest.fn((req, res) => res.json({ handler: 'listOffers' })),
  listMyOffers: jest.fn((req, res) => res.json({ handler: 'listMyOffers' })),
  recordConsignmentSale: jest.fn((req, res) => res.json({ handler: 'recordConsignmentSale' })),
  recordDelivery: jest.fn((req, res) => res.json({ handler: 'recordDelivery' })),
  rejectOffer: jest.fn((req, res) => res.json({ handler: 'rejectOffer' })),
  updateOfferStatus: jest.fn((req, res) => res.json({ handler: 'updateOfferStatus' })),
  verifyFarmer: jest.fn((req, res) => res.json({ handler: 'verifyFarmer' })),
  verifyOffer: jest.fn((req, res) => res.json({ handler: 'verifyOffer' })),
}));

jest.mock('../src/controllers/adminController', () => ({
  listUsers: jest.fn((req, res) => res.json({ handler: 'listUsers' })),
  toggleUserActive: jest.fn((req, res) => res.json({ handler: 'toggleUserActive' })),
  createCooperative: jest.fn((req, res) => res.status(201).json({ handler: 'createCooperative' })),
  verifyCooperative: jest.fn((req, res) => res.json({ handler: 'verifyCooperative' })),
  getPlatformStats: jest.fn((req, res) => res.json({ handler: 'getPlatformStats' })),
}));

jest.mock('../src/controllers/cooperativeApplicationController', () => ({
  approveApplication: jest.fn((req, res) => res.json({ handler: 'approveApplication' })),
  listApplications: jest.fn((req, res) => res.json({ handler: 'listApplications' })),
  rejectApplication: jest.fn((req, res) => res.json({ handler: 'rejectApplication' })),
}));

jest.mock('../src/controllers/paymentController', () => ({
  confirmOfferPaymentDetails: jest.fn((req, res) => res.json({ handler: 'confirmOfferPaymentDetails' })),
  darajaResult: jest.fn((req, res) => res.json({ handler: 'darajaResult' })),
  darajaTimeout: jest.fn((req, res) => res.json({ handler: 'darajaTimeout' })),
  getOfferPayment: jest.fn((req, res) => res.json({ handler: 'getOfferPayment' })),
  initiateOfferPayout: jest.fn((req, res) => res.json({ handler: 'initiateOfferPayout' })),
}));

jest.mock('../src/middleware/auth', () => ({
  authenticate: jest.fn((req, res, next) => {
    req.user = {
      id: 1,
      role: req.get('x-test-role') || 'COOPERATIVE_STAFF',
      cooperativeId: 2,
    };
    next();
  }),
  authorize: jest.fn((...roles) => (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ success: false });
    }
    return next();
  }),
  attachActiveMembershipForCooperativeStaff: jest.fn((req, res, next) => {
    if (req.user.role === 'COOPERATIVE_STAFF') {
      req.cooperativeMembership = { cooperativeId: 2, role: 'OWNER', isActive: true };
    }
    next();
  }),
  requireActiveCooperativeMembership: jest.fn((req, res, next) => {
    req.cooperativeMembership = { cooperativeId: 2, role: 'OWNER', isActive: true };
    next();
  }),
  requireVerifiedCooperative: jest.fn((req, res, next) => next()),
}));

const express = require('express');
const request = require('supertest');
const batchController = require('../src/controllers/batchController');
const orderController = require('../src/controllers/orderController');
const marketplaceReviewController = require('../src/controllers/marketplaceReviewController');
const harvestOfferController = require('../src/controllers/harvestOfferController');
const adminController = require('../src/controllers/adminController');
const paymentController = require('../src/controllers/paymentController');
const authMiddleware = require('../src/middleware/auth');
const {
  reportRateLimit,
  reviewWriteRateLimit,
} = require('../src/middleware/reviewRateLimit');
const batchRouter = require('../src/routes/batches');
const orderRouter = require('../src/routes/orders');
const reviewRouter = require('../src/routes/reviews');
const listingRouter = require('../src/routes/listings');
const harvestOfferRouter = require('../src/routes/harvestOffers');
const adminRouter = require('../src/routes/admin');
const paymentRouter = require('../src/routes/payments');

const app = express();
app.use(express.json());
app.use('/batches', batchRouter);
app.use('/orders', orderRouter);
app.use('/reviews', reviewRouter);
app.use('/listings', listingRouter);
app.use('/offers', harvestOfferRouter);
app.use('/harvest-offers', harvestOfferRouter);
app.use('/admin', adminRouter);
app.use('/payments', paymentRouter);

beforeEach(() => {
  jest.clearAllMocks();
  reportRateLimit.resetKey('user:1');
  reviewWriteRateLimit.resetKey('user:1');
});

test('GET /batches/my dispatches to getMyBatches before the parameter route', async () => {
  const response = await request(app).get('/batches/my');

  expect(response.status).toBe(200);
  expect(response.body.handler).toBe('getMyBatches');
  expect(batchController.getMyBatches).toHaveBeenCalledTimes(1);
  expect(batchController.getBatch).not.toHaveBeenCalled();
});

test('POST /batches/:batchId/reports dispatches to the public report handler', async () => {
  const response = await request(app).post('/batches/BAR-2026-099/reports').send({});

  expect(response.status).toBe(201);
  expect(response.body.handler).toBe('reportSuspiciousJar');
  expect(batchController.reportSuspiciousJar).toHaveBeenCalledTimes(1);
});

test('PUT /admin/cooperatives/:id/verify dispatches to the admin verification controller', async () => {
  const response = await request(app)
    .put('/admin/cooperatives/9/verify')
    .set('x-test-role', 'ADMIN')
    .send({});

  expect(response.status).toBe(200);
  expect(response.body.handler).toBe('verifyCooperative');
  expect(adminController.verifyCooperative).toHaveBeenCalledTimes(1);
});

describe('order route role gates', () => {
  test('BUYER can create an order', async () => {
    const response = await request(app)
      .post('/orders')
      .set('x-test-role', 'BUYER')
      .send({});

    expect(response.status).toBe(201);
    expect(orderController.createOrder).toHaveBeenCalledTimes(1);
  });

  test.each(['COOPERATIVE_STAFF', 'ADMIN', 'FARMER'])(
    '%s cannot create an order',
    async (role) => {
      const response = await request(app)
        .post('/orders')
        .set('x-test-role', role)
        .send({});

      expect(response.status).toBe(403);
      expect(orderController.createOrder).not.toHaveBeenCalled();
    }
  );

  test.each(['BUYER', 'COOPERATIVE_STAFF', 'ADMIN'])(
    '%s can use both order read routes',
    async (role) => {
      const listResponse = await request(app).get('/orders').set('x-test-role', role);
      const detailResponse = await request(app).get('/orders/9').set('x-test-role', role);

      expect(listResponse.status).toBe(200);
      expect(detailResponse.status).toBe(200);
      expect(orderController.listOrders).toHaveBeenCalledTimes(1);
      expect(orderController.getOrder).toHaveBeenCalledTimes(1);
    }
  );

  test('FARMER cannot use either order read route', async () => {
    const listResponse = await request(app).get('/orders').set('x-test-role', 'FARMER');
    const detailResponse = await request(app).get('/orders/9').set('x-test-role', 'FARMER');

    expect(listResponse.status).toBe(403);
    expect(detailResponse.status).toBe(403);
    expect(orderController.listOrders).not.toHaveBeenCalled();
    expect(orderController.getOrder).not.toHaveBeenCalled();
  });

  test('active cooperative staff can update order status', async () => {
    const response = await request(app)
      .put('/orders/9/status')
      .set('x-test-role', 'COOPERATIVE_STAFF')
      .send({ status: 'CONFIRMED' });

    expect(response.status).toBe(200);
    expect(orderController.updateOrderStatus).toHaveBeenCalledTimes(1);
  });

  test.each(['BUYER', 'FARMER', 'ADMIN'])(
    '%s cannot update order status',
    async (role) => {
      const response = await request(app)
        .put('/orders/9/status')
        .set('x-test-role', role)
        .send({ status: 'CONFIRMED' });

      expect(response.status).toBe(403);
      expect(orderController.updateOrderStatus).not.toHaveBeenCalled();
    }
  );

  test('BUYER can confirm receipt with the POST endpoint', async () => {
    const response = await request(app)
      .post('/orders/9/confirm-receipt')
      .set('x-test-role', 'BUYER')
      .send({});

    expect(response.status).toBe(200);
    expect(response.body.handler).toBe('confirmOrderReceipt');
    expect(orderController.confirmOrderReceipt).toHaveBeenCalledTimes(1);
  });

  test('PUT receipt confirmation remains available for compatibility', async () => {
    const response = await request(app)
      .put('/orders/9/confirm-receipt')
      .set('x-test-role', 'BUYER')
      .send({});

    expect(response.status).toBe(200);
    expect(orderController.confirmOrderReceipt).toHaveBeenCalledTimes(1);
  });

  test('only BUYER can request pending-order cancellation', async () => {
    const response = await request(app)
      .post('/orders/9/cancel')
      .set('x-test-role', 'BUYER')
      .send({});

    expect(response.status).toBe(200);
    expect(response.body.handler).toBe('cancelOrder');
    expect(orderController.cancelOrder).toHaveBeenCalledTimes(1);
  });

  test.each(['COOPERATIVE_STAFF', 'ADMIN', 'FARMER'])(
    '%s cannot use buyer order cancellation',
    async (role) => {
      const response = await request(app)
        .post('/orders/9/cancel')
        .set('x-test-role', role)
        .send({});

      expect(response.status).toBe(403);
      expect(orderController.cancelOrder).not.toHaveBeenCalled();
    }
  );

  test.each(['COOPERATIVE_STAFF', 'ADMIN', 'FARMER'])(
    '%s cannot confirm receipt',
    async (role) => {
      const response = await request(app)
        .put('/orders/9/confirm-receipt')
        .set('x-test-role', role)
        .send({});

      expect(response.status).toBe(403);
      expect(orderController.confirmOrderReceipt).not.toHaveBeenCalled();
    }
  );

  test('buyers can report order issues and cooperative staff can read them', async () => {
    const createResponse = await request(app)
      .post('/orders/9/issues')
      .set('x-test-role', 'BUYER')
      .send({});
    const listResponse = await request(app)
      .get('/orders/9/issues')
      .set('x-test-role', 'COOPERATIVE_STAFF');

    expect(createResponse.status).toBe(201);
    expect(createResponse.body.handler).toBe('createOrderIssue');
    expect(listResponse.status).toBe(200);
    expect(listResponse.body.handler).toBe('listOrderIssues');
  });

  test('buyers can create a review from the order resource', async () => {
    const response = await request(app)
      .post('/orders/9/review')
      .set('x-test-role', 'BUYER')
      .send({ rating: 5 });

    expect(response.status).toBe(201);
    expect(response.body.handler).toBe('createReview');
    expect(marketplaceReviewController.createReview).toHaveBeenCalledTimes(1);
  });
});

describe('marketplace review route role gates', () => {
  test('listing review reads are public', async () => {
    const response = await request(app).get('/listings/3/reviews');

    expect(response.status).toBe(200);
    expect(response.body.handler).toBe('listListingReviews');
  });

  test('buyers can create and inspect their reviews', async () => {
    const create = await request(app)
      .post('/reviews')
      .set('x-test-role', 'BUYER')
      .send({});
    const mine = await request(app)
      .get('/reviews/mine')
      .set('x-test-role', 'BUYER');

    expect(create.status).toBe(201);
    expect(create.body.handler).toBe('createReview');
    expect(mine.status).toBe(200);
    expect(mine.body.handler).toBe('listMyReviews');
  });

  test('review routes expose PATCH updates and the singular report path', async () => {
    const update = await request(app)
      .patch('/reviews/4')
      .set('x-test-role', 'BUYER')
      .send({ rating: 4 });
    const report = await request(app)
      .post('/reviews/4/report')
      .set('x-test-role', 'BUYER')
      .send({ reason: 'SPAM' });

    expect(update.status).toBe(200);
    expect(update.body.handler).toBe('updateReview');
    expect(report.status).toBe(201);
    expect(report.body.handler).toBe('reportReview');
  });

  test('review writes and reports have independent per-user rate limits', async () => {
    const reviewResponses = [];
    for (let index = 0; index < 11; index += 1) {
      reviewResponses.push(
        await request(app)
          .post('/reviews')
          .set('x-test-role', 'BUYER')
          .send({ rating: 5 })
      );
    }
    expect(reviewResponses.slice(0, 10).every((response) => response.status === 201)).toBe(true);
    expect(reviewResponses[10].status).toBe(429);

    const reportResponses = [];
    for (let index = 0; index < 6; index += 1) {
      reportResponses.push(
        await request(app)
          .post('/reviews/4/report')
          .set('x-test-role', 'BUYER')
          .send({ reason: 'SPAM' })
      );
    }
    expect(reportResponses.slice(0, 5).every((response) => response.status === 201)).toBe(true);
    expect(reportResponses[5].status).toBe(429);
  });

  test('cooperative staff can reply, but buyers cannot reply', async () => {
    const staffReply = await request(app)
      .post('/reviews/4/reply')
      .set('x-test-role', 'COOPERATIVE_STAFF')
      .send({ body: 'Thank you for your feedback.' });
    const buyerReply = await request(app)
      .post('/reviews/4/reply')
      .set('x-test-role', 'BUYER')
      .send({ body: 'A reply.' });

    expect(staffReply.status).toBe(201);
    expect(staffReply.body.handler).toBe('replyToReview');
    expect(buyerReply.status).toBe(403);
  });

  test('only administrators can moderate reviews', async () => {
    const admin = await request(app)
      .put('/admin/reviews/4/status')
      .set('x-test-role', 'ADMIN')
      .send({ status: 'HIDDEN' });
    const buyer = await request(app)
      .put('/admin/reviews/4/status')
      .set('x-test-role', 'BUYER')
      .send({ status: 'HIDDEN' });

    expect(admin.status).toBe(200);
    expect(admin.body.handler).toBe('updateReviewStatus');
    expect(buyer.status).toBe(403);
  });
});

describe('harvest-offer route role gates', () => {
  test('FARMER reaches /my before staff-only routes', async () => {
    const response = await request(app)
      .get('/harvest-offers/my')
      .set('x-test-role', 'FARMER');

    expect(response.status).toBe(200);
    expect(response.body.handler).toBe('listMyOffers');
    expect(harvestOfferController.listMyOffers).toHaveBeenCalledTimes(1);
    expect(harvestOfferController.listOffers).not.toHaveBeenCalled();
  });

  test('FARMER can only read their offer detail through /my/:id', async () => {
    const response = await request(app)
      .get('/offers/my/NTO-20261123-ABC123')
      .set('x-test-role', 'FARMER');

    expect(response.status).toBe(200);
    expect(response.body.handler).toBe('getMyOffer');
    expect(harvestOfferController.getMyOffer).toHaveBeenCalledTimes(1);
  });

  test('cooperative staff can use the explicit offer lifecycle routes', async () => {
      const role = 'COOPERATIVE_STAFF';
      const listResponse = await request(app)
        .get('/offers')
        .set('x-test-role', role);
      const lifecycleResponses = await Promise.all([
        request(app).put('/offers/offer-id/accept').set('x-test-role', role).send({}),
        request(app).put('/offers/offer-id/reject').set('x-test-role', role).send({}),
        request(app).put('/offers/offer-id/delivery').set('x-test-role', role).send({}),
        request(app).put('/offers/offer-id/verify').set('x-test-role', role).send({}),
        request(app).put('/offers/offer-id/sold').set('x-test-role', role).send({}),
        request(app).put('/offers/offer-id/status').set('x-test-role', role).send({}),
        request(app).put('/offers/farmers/9/verify').set('x-test-role', role).send({}),
      ]);

      expect(listResponse.status).toBe(200);
      lifecycleResponses.forEach((response) => expect(response.status).toBe(200));
  });

  test('ADMIN cannot use cooperative offer lifecycle routes', async () => {
    const response = await request(app)
      .put('/offers/offer-id/accept')
      .set('x-test-role', 'ADMIN')
      .send({});

    expect(response.status).toBe(403);
    expect(harvestOfferController.acceptOffer).not.toHaveBeenCalled();
  });

  test('the same router is available under the legacy harvest-offers prefix', async () => {
    const response = await request(app)
      .get('/harvest-offers')
      .set('x-test-role', 'COOPERATIVE_STAFF');

    expect(response.status).toBe(200);
    expect(response.body.handler).toBe('listOffers');
  });

  test('removed settlement and POST verification routes are not preserved', async () => {
    const settlement = await request(app)
      .put('/offers/offer-id/settlement')
      .set('x-test-role', 'COOPERATIVE_STAFF')
      .send({});
    const postVerify = await request(app)
      .post('/offers/offer-id/verify')
      .set('x-test-role', 'COOPERATIVE_STAFF')
      .send({});

    expect(settlement.status).toBe(404);
    expect(postVerify.status).toBe(404);
  });

  test('FARMER cannot use staff harvest-offer routes', async () => {
    const response = await request(app)
      .get('/harvest-offers')
      .set('x-test-role', 'FARMER');

    expect(response.status).toBe(403);
    expect(harvestOfferController.listOffers).not.toHaveBeenCalled();
  });
});

describe('payment route role gates', () => {
  test.each(['/payments/daraja/result', '/payments/daraja/timeout'])(
    '%s is a public callback route',
    async (path) => {
      const response = await request(app).post(path).send({});

      expect(response.status).toBe(200);
      expect(authMiddleware.authenticate).not.toHaveBeenCalled();
    }
  );

  test('FARMER can confirm and inspect only through authenticated payment routes', async () => {
    const confirm = await request(app)
      .post('/payments/offers/offer-id/confirm-details')
      .set('x-test-role', 'FARMER')
      .send({ pin: '2468' });
    const inspect = await request(app)
      .get('/payments/offers/offer-id')
      .set('x-test-role', 'FARMER');
    const payout = await request(app)
      .post('/payments/offers/offer-id/payout')
      .set('x-test-role', 'FARMER')
      .send({ reference: 'PAY-1' });

    expect(confirm.body.handler).toBe('confirmOfferPaymentDetails');
    expect(inspect.body.handler).toBe('getOfferPayment');
    expect(payout.status).toBe(403);
    expect(paymentController.initiateOfferPayout).not.toHaveBeenCalled();
  });

  test('cooperative staff can initiate a payout', async () => {
      const role = 'COOPERATIVE_STAFF';
      const response = await request(app)
        .post('/payments/offers/offer-id/payout')
        .set('x-test-role', role)
        .send({ reference: 'PAY-1' });

      expect(response.status).toBe(200);
      expect(response.body.handler).toBe('initiateOfferPayout');
  });

  test('ADMIN cannot initiate a cooperative payout', async () => {
    const response = await request(app)
      .post('/payments/offers/offer-id/payout')
      .set('x-test-role', 'ADMIN')
      .send({ reference: 'PAY-1' });

    expect(response.status).toBe(403);
    expect(paymentController.initiateOfferPayout).not.toHaveBeenCalled();
  });
});

test('admin role and cooperative assignment routes were removed', async () => {
  const roleResponse = await request(app)
    .put('/admin/users/9/role')
    .set('x-test-role', 'ADMIN')
    .send({ role: 'BUYER' });
  const cooperativeResponse = await request(app)
    .put('/admin/users/9/cooperative')
    .set('x-test-role', 'ADMIN')
    .send({ cooperativeId: 2 });

  expect(roleResponse.status).toBe(404);
  expect(cooperativeResponse.status).toBe(404);
});

test('GET /admin/orders is a dedicated read-only admin order list', async () => {
  const response = await request(app)
    .get('/admin/orders?status=PENDING')
    .set('x-test-role', 'ADMIN');

  expect(response.status).toBe(200);
  expect(response.body.handler).toBe('listAdminOrders');
  expect(orderController.listAdminOrders).toHaveBeenCalledTimes(1);
});

test('admin report and issue queues are available to administrators only', async () => {
  const reports = await request(app)
    .get('/admin/reviews/reports')
    .set('x-test-role', 'ADMIN');
  const issues = await request(app)
    .get('/admin/order-issues')
    .set('x-test-role', 'ADMIN');
  const buyerReports = await request(app)
    .get('/admin/reviews/reports')
    .set('x-test-role', 'BUYER');

  expect(reports.body.handler).toBe('listAdminReviewReports');
  expect(issues.body.handler).toBe('listAdminOrderIssues');
  expect(buyerReports.status).toBe(403);
});
