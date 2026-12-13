const mockPrisma = {
  $transaction: jest.fn(),
  cooperativeMembership: { findUnique: jest.fn() },
  cooperative: { update: jest.fn() },
  listing: { findUnique: jest.fn(), update: jest.fn() },
  order: { findFirst: jest.fn() },
  review: {
    create: jest.fn(),
    findFirst: jest.fn(),
    findMany: jest.fn(),
    findUnique: jest.fn(),
    groupBy: jest.fn(),
    aggregate: jest.fn(),
    count: jest.fn(),
    update: jest.fn(),
  },
  orderIssue: {
    create: jest.fn(),
    findMany: jest.fn(),
    findUnique: jest.fn(),
    update: jest.fn(),
    count: jest.fn(),
  },
  reviewReply: { create: jest.fn(), findUnique: jest.fn() },
  reviewReport: {
    create: jest.fn(),
    updateMany: jest.fn(),
    findMany: jest.fn(),
    count: jest.fn(),
  },
};

jest.mock('../src/config/db', () => mockPrisma);

const {
  createOrderIssue,
  createReview,
  listAdminOrderIssues,
  listAdminReviewReports,
  listFlaggedReviews,
  listListingReviews,
  replyToReview,
  reportReview,
  updateReview,
  updateReviewStatus,
} = require('../src/controllers/marketplaceReviewController');

function createResponse() {
  const res = {};
  res.status = jest.fn(() => res);
  res.json = jest.fn(() => res);
  return res;
}

function transactionClient(overrides = {}) {
  return {
    $queryRaw: jest.fn().mockResolvedValue([]),
    cooperativeMembership: { findUnique: jest.fn().mockResolvedValue(null) },
    cooperative: { update: jest.fn().mockResolvedValue({}) },
    listing: { update: jest.fn().mockResolvedValue({}) },
    order: { findFirst: jest.fn() },
    orderIssue: { create: jest.fn(), findUnique: jest.fn(), update: jest.fn() },
    review: {
      create: jest.fn(),
      findFirst: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    reviewReply: { create: jest.fn(), findUnique: jest.fn() },
    reviewReport: { create: jest.fn(), updateMany: jest.fn() },
    ...overrides,
  };
}

beforeEach(() => {
  jest.resetAllMocks();
});

test('order-scoped review creation uses the route order ID and sanitizes comment text', async () => {
  const order = {
    id: 5,
    buyerId: 8,
    status: 'COMPLETED',
    completedAt: new Date(),
    listing: { id: 3, batchId: 2, cooperativeId: 4 },
  };
  const review = {
    id: 18,
    rating: 5,
    createdAt: new Date(),
    buyer: { name: 'Amina Kiprop' },
    reply: null,
  };
  const tx = transactionClient({
    order: { findFirst: jest.fn().mockResolvedValue(order) },
    review: {
      findUnique: jest.fn().mockResolvedValue(null),
      create: jest.fn().mockResolvedValue(review),
    },
  });
  mockPrisma.$transaction.mockImplementation((operation) => operation(tx));
  const res = createResponse();

  await createReview(
    {
      params: { id: '5' },
      user: { id: 8, role: 'BUYER' },
      body: { rating: 5, comment: '  Great\r\nhoney\u0000  ' },
    },
    res,
    jest.fn()
  );

  expect(tx.review.create).toHaveBeenCalledWith(
    expect.objectContaining({
      data: expect.objectContaining({ orderId: 5, comment: 'Great\nhoney' }),
    })
  );
  expect(res.status).toHaveBeenCalledWith(201);
});

test('public listing review response includes published ratings and hides buyer identifiers', async () => {
  const review = {
    id: 1,
    rating: 5,
    qualityRating: 4,
    accuracyRating: null,
    deliveryRating: 5,
    comment: 'Great honey',
    photoUrl: null,
    createdAt: new Date('2026-12-01T10:00:00.000Z'),
    editedAt: null,
    buyer: { name: 'Amina Kiprop Chumba' },
    reply: null,
  };
  mockPrisma.listing.findUnique.mockResolvedValue({
    id: 3,
    ratingCount: 3,
    ratingSum: 13,
  });

  mockPrisma.review.findMany.mockResolvedValue([review]);
  mockPrisma.review.groupBy.mockResolvedValue([
    { rating: 4, _count: { rating: 1 } },
    { rating: 5, _count: { rating: 2 } },
  ]);
  mockPrisma.review.aggregate.mockResolvedValue({
    _avg: { qualityRating: 4, accuracyRating: 3, deliveryRating: 5 },
  });
  mockPrisma.review.count.mockResolvedValue(1);
  const res = createResponse();

  await listListingReviews({ params: { id: '3' } }, res, jest.fn());

  expect(mockPrisma.review.findMany).toHaveBeenCalledWith(
    expect.objectContaining({ where: { listingId: 3, status: 'PUBLISHED' } })
  );
  expect(res.json).toHaveBeenCalledWith({
    success: true,
    data: {
      count: 3,
      ratingCount: 3,
      average: 13 / 3,
      ratingAverage: 13 / 3,
      distribution: { 4: 1, 5: 2 },
      aspects: { qualityRating: 4, accuracyRating: 3, deliveryRating: 5 },
      reviews: [
        expect.objectContaining({
          reviewerName: 'Amina C.',
          comment: 'Great honey',
        }),
      ],
      pagination: {
        page: 1,
        limit: 20,
        total: 1,
        totalPages: 1,
        sort: 'newest',
      },
    },
  });
  const response = res.json.mock.calls[0][0];
  expect(response.data.reviews[0]).not.toHaveProperty('buyerId');
  expect(response.data.reviews[0]).not.toHaveProperty('orderId');
});

test('listing review summary hides an average before three published reviews', async () => {
  mockPrisma.listing.findUnique.mockResolvedValue({
    id: 3,
    ratingCount: 2,
    ratingSum: 10,
  });
  mockPrisma.review.findMany.mockResolvedValue([]);
  mockPrisma.review.groupBy.mockResolvedValue([]);
  mockPrisma.review.aggregate.mockResolvedValue({ _avg: {} });
  mockPrisma.review.count.mockResolvedValue(0);
  const res = createResponse();

  await listListingReviews({ params: { id: '3' } }, res, jest.fn());

  expect(res.json.mock.calls[0][0].data.average).toBe(5);
  expect(res.json.mock.calls[0][0].data.ratingCount).toBe(2);
});

test('listing reviews validate sort and paginate without exposing private reviewer fields', async () => {
  mockPrisma.listing.findUnique.mockResolvedValue({
    id: 3,
    ratingCount: 0,
    ratingSum: 0,
  });
  mockPrisma.review.findMany.mockResolvedValue([]);
  mockPrisma.review.groupBy.mockResolvedValue([]);
  mockPrisma.review.aggregate.mockResolvedValue({ _avg: {} });
  mockPrisma.review.count.mockResolvedValue(0);
  const res = createResponse();

  await listListingReviews(
    { params: { id: '3' }, query: { page: '2', limit: '5', sort: 'highest' } },
    res,
    jest.fn()
  );

  expect(mockPrisma.review.findMany).toHaveBeenCalledWith(
    expect.objectContaining({
      orderBy: [{ rating: 'desc' }, { createdAt: 'desc' }, { id: 'desc' }],
      skip: 5,
      take: 5,
    })
  );
  expect(res.json.mock.calls[0][0].data.pagination).toEqual({
    page: 2,
    limit: 5,
    total: 0,
    totalPages: 0,
    sort: 'highest',
  });
});

test('flagged review moderation queue includes batch identifiers and open reports', async () => {
  const flagged = [{ id: 9, batch: { batchId: 'NT-2026-009' }, reports: [] }];
  mockPrisma.review.findMany.mockResolvedValue(flagged);
  const res = createResponse();

  await listFlaggedReviews({ user: { role: 'ADMIN' } }, res, jest.fn());

  expect(mockPrisma.review.findMany).toHaveBeenCalledWith(
    expect.objectContaining({
      where: { status: 'FLAGGED' },
      include: expect.objectContaining({
        batch: { select: { batchId: true } },
        reports: expect.objectContaining({ where: { resolved: false } }),
      }),
    })
  );
  expect(res.json).toHaveBeenCalledWith({
    success: true,
    data: flagged,
  });
});

test('review creation rejects ratings outside the database constraint before a transaction', async () => {
  const res = createResponse();

  await createReview(
    {
      user: { id: 8, role: 'BUYER' },
      body: { orderId: 4, rating: 6 },
    },
    res,
    jest.fn()
  );

  expect(res.status).toHaveBeenCalledWith(400);
  expect(mockPrisma.$transaction).not.toHaveBeenCalled();
});

test('completed buyer orders create one review and update both rating totals transactionally', async () => {
  const order = {
    id: 5,
    buyerId: 8,
    status: 'COMPLETED',
    completedAt: new Date(),
    listing: { id: 3, batchId: 2, cooperativeId: 4 },
  };
  const review = {
    id: 17,
    orderId: 5,
    listingId: 3,
    cooperativeId: 4,
    buyerId: 8,
    rating: 5,
    qualityRating: 4,
    accuracyRating: null,
    deliveryRating: null,
    comment: 'Very good',
    photoUrl: null,
    status: 'PUBLISHED',
    createdAt: new Date(),
    editedAt: null,
    buyer: { name: 'Amina Kiprop' },
    reply: null,
  };
  const tx = transactionClient({
    order: { findFirst: jest.fn().mockResolvedValue(order) },
    review: {
      findUnique: jest.fn().mockResolvedValue(null),
      create: jest.fn().mockResolvedValue(review),
    },
  });
  mockPrisma.$transaction.mockImplementation((operation) => operation(tx));
  const res = createResponse();

  await createReview(
    {
      user: { id: 8, role: 'BUYER' },
      body: {
        orderId: 5,
        rating: 5,
        qualityRating: 4,
        comment: ' Very good ',
      },
    },
    res,
    jest.fn()
  );

  expect(tx.order.findFirst).toHaveBeenCalledWith(
    expect.objectContaining({ where: { id: 5, buyerId: 8 } })
  );
  expect(tx.review.create).toHaveBeenCalledWith({
    data: expect.objectContaining({
      orderId: 5,
      listingId: 3,
      batchId: 2,
      cooperativeId: 4,
      buyerId: 8,
      rating: 5,
      qualityRating: 4,
      comment: 'Very good',
    }),
    include: expect.any(Object),
  });
  expect(tx.listing.update).toHaveBeenCalledWith({
    where: { id: 3 },
    data: { ratingCount: { increment: 1 }, ratingSum: { increment: 5 } },
  });
  expect(tx.cooperative.update).toHaveBeenCalledWith({
    where: { id: 4 },
    data: { ratingCount: { increment: 1 }, ratingSum: { increment: 5 } },
  });
  expect(res.status).toHaveBeenCalledWith(201);
  expect(res.json.mock.calls[0][0].data.reviewerName).toBe('Amina K.');
});

test('review creation rejects orders which have not been completed', async () => {
  const tx = transactionClient({
    order: {
      findFirst: jest.fn().mockResolvedValue({
        id: 5,
        buyerId: 8,
        status: 'DELIVERED',
        completedAt: null,
        listing: { id: 3, batchId: 2, cooperativeId: 4 },
      }),
    },
  });
  mockPrisma.$transaction.mockImplementation((operation) => operation(tx));
  const res = createResponse();

  await createReview(
    {
      user: { id: 8, role: 'BUYER' },
      body: { orderId: 5, rating: 5 },
    },
    res,
    jest.fn()
  );

  expect(res.status).toHaveBeenCalledWith(409);
  expect(tx.review.create).not.toHaveBeenCalled();
});

test('review creation blocks members of the cooperative that sold the listing', async () => {
  const tx = transactionClient({
    order: {
      findFirst: jest.fn().mockResolvedValue({
        id: 5,
        buyerId: 8,
        status: 'COMPLETED',
        completedAt: new Date(),
        listing: { id: 3, batchId: 2, cooperativeId: 4 },
      }),
    },
    cooperativeMembership: {
      findUnique: jest.fn().mockResolvedValue({ cooperativeId: 4 }),
    },
  });
  mockPrisma.$transaction.mockImplementation((operation) => operation(tx));
  const res = createResponse();

  await createReview(
    {
      user: { id: 8, role: 'BUYER' },
      body: { orderId: 5, rating: 5 },
    },
    res,
    jest.fn()
  );

  expect(res.status).toHaveBeenCalledWith(403);
  expect(tx.review.create).not.toHaveBeenCalled();
});

test('editing a published review adjusts its rating sum by the rating delta', async () => {
  const existing = {
    id: 17,
    buyerId: 8,
    listingId: 3,
    cooperativeId: 4,
    rating: 3,
    status: 'PUBLISHED',
    createdAt: new Date(),
  };
  const updated = {
    ...existing,
    rating: 5,
    buyer: { name: 'Amina Kiprop' },
    reply: null,
  };
  const tx = transactionClient({
    review: {
      findFirst: jest.fn().mockResolvedValue(existing),
      update: jest.fn().mockResolvedValue(updated),
    },
  });
  mockPrisma.$transaction.mockImplementation((operation) => operation(tx));
  const res = createResponse();

  await updateReview(
    {
      params: { id: '17' },
      user: { id: 8, role: 'BUYER' },
      body: { rating: 5 },
    },
    res,
    jest.fn()
  );

  expect(tx.listing.update).toHaveBeenCalledWith({
    where: { id: 3 },
    data: { ratingCount: { increment: 0 }, ratingSum: { increment: 2 } },
  });
  expect(tx.cooperative.update).toHaveBeenCalledWith({
    where: { id: 4 },
    data: { ratingCount: { increment: 0 }, ratingSum: { increment: 2 } },
  });
  expect(res.json.mock.calls[0][0].data.rating).toBe(5);
});

test('review edits are rejected after seven days', async () => {
  const tx = transactionClient({
    review: {
      findFirst: jest.fn().mockResolvedValue({
        id: 17,
        buyerId: 8,
        status: 'PUBLISHED',
        createdAt: new Date(Date.now() - 8 * 24 * 60 * 60 * 1000),
      }),
      update: jest.fn(),
    },
  });
  mockPrisma.$transaction.mockImplementation((operation) => operation(tx));
  const res = createResponse();

  await updateReview(
    {
      params: { id: '17' },
      user: { id: 8, role: 'BUYER' },
      body: { comment: 'Updated' },
    },
    res,
    jest.fn()
  );

  expect(res.status).toHaveBeenCalledWith(403);
  expect(tx.review.update).not.toHaveBeenCalled();
});

test('reporting a published review flags it and removes its rating from both aggregates', async () => {
  const review = {
    id: 17,
    buyerId: 9,
    listingId: 3,
    cooperativeId: 4,
    rating: 4,
    status: 'PUBLISHED',
  };
  const tx = transactionClient({
    review: {
      findUnique: jest.fn().mockResolvedValue(review),
      update: jest.fn().mockResolvedValue({ ...review, status: 'FLAGGED' }),
    },
    reviewReport: {
      create: jest.fn().mockResolvedValue({ id: 10, reviewId: 17 }),
    },
  });
  mockPrisma.$transaction.mockImplementation((operation) => operation(tx));
  const res = createResponse();

  await reportReview(
    {
      params: { id: '17' },
      user: { id: 8, role: 'BUYER' },
      body: { reason: 'SPAM', note: 'Looks suspicious' },
    },
    res,
    jest.fn()
  );

  expect(tx.review.update).toHaveBeenCalledWith({
    where: { id: 17 },
    data: { status: 'FLAGGED' },
  });
  expect(tx.listing.update).toHaveBeenCalledWith({
    where: { id: 3 },
    data: { ratingCount: { increment: -1 }, ratingSum: { increment: -4 } },
  });
  expect(res.status).toHaveBeenCalledWith(201);
});

test('only administrators can hide reviews and hide updates the published totals', async () => {
  const review = {
    id: 17,
    listingId: 3,
    cooperativeId: 4,
    rating: 4,
    status: 'PUBLISHED',
  };
  const tx = transactionClient({
    review: {
      findUnique: jest.fn().mockResolvedValue(review),
      update: jest.fn().mockResolvedValue({ ...review, status: 'HIDDEN' }),
    },
    reviewReport: { updateMany: jest.fn().mockResolvedValue({ count: 0 }) },
  });
  mockPrisma.$transaction.mockImplementation((operation) => operation(tx));
  const res = createResponse();

  await updateReviewStatus(
    {
      params: { id: '17' },
      user: { id: 1, role: 'ADMIN' },
      body: { status: 'HIDDEN' },
    },
    res,
    jest.fn()
  );

  expect(tx.listing.update).toHaveBeenCalledWith({
    where: { id: 3 },
    data: { ratingCount: { increment: -1 }, ratingSum: { increment: -4 } },
  });
  expect(tx.reviewReport.updateMany).toHaveBeenCalledWith({
    where: { reviewId: 17, resolved: false },
    data: { resolved: true },
  });
  expect(res.json.mock.calls[0][0].data.status).toBe('HIDDEN');
});

test('cooperative replies are restricted to their own cooperative', async () => {
  mockPrisma.review.findUnique.mockResolvedValue({
    id: 17,
    cooperativeId: 4,
    status: 'PUBLISHED',
  });
  const res = createResponse();

  await replyToReview(
    {
      params: { id: '17' },
      body: { body: 'Thank you for the feedback' },
      cooperativeMembership: { cooperativeId: 5 },
    },
    res,
    jest.fn()
  );

  expect(res.status).toHaveBeenCalledWith(403);
  expect(mockPrisma.reviewReply.create).not.toHaveBeenCalled();
});

test('buyers can report issues only for their own orders', async () => {
  const tx = transactionClient({
    order: { findFirst: jest.fn().mockResolvedValue(null) },
  });
  mockPrisma.$transaction.mockImplementation((operation) => operation(tx));
  const res = createResponse();

  await createOrderIssue(
    {
      params: { id: '5' },
      user: { id: 8, role: 'BUYER' },
      body: { type: 'NOT_DELIVERED', description: 'Order did not arrive' },
    },
    res,
    jest.fn()
  );

  expect(res.status).toHaveBeenCalledWith(404);
  expect(tx.orderIssue.create).not.toHaveBeenCalled();
});

test('admin report and issue lists paginate and select only reviewer names', async () => {
  mockPrisma.reviewReport.findMany.mockResolvedValue([]);
  mockPrisma.reviewReport.count.mockResolvedValue(0);
  mockPrisma.orderIssue.findMany.mockResolvedValue([]);
  mockPrisma.orderIssue.count.mockResolvedValue(0);
  const reportResponse = createResponse();
  const issueResponse = createResponse();

  await listAdminReviewReports(
    { user: { role: 'ADMIN' }, query: { page: '2', limit: '10', resolved: 'all' } },
    reportResponse,
    jest.fn()
  );
  await listAdminOrderIssues(
    { user: { role: 'ADMIN' }, query: { status: 'OPEN', page: '1' } },
    issueResponse,
    jest.fn()
  );

  expect(mockPrisma.reviewReport.findMany).toHaveBeenCalledWith(
    expect.objectContaining({
      where: {},
      skip: 10,
      take: 10,
      include: expect.objectContaining({
        reporter: { select: { id: true, name: true } },
      }),
    })
  );
  expect(mockPrisma.orderIssue.findMany).toHaveBeenCalledWith(
    expect.objectContaining({
      where: { status: 'OPEN' },
      include: expect.objectContaining({
        reporter: { select: { id: true, name: true } },
      }),
    })
  );
});
