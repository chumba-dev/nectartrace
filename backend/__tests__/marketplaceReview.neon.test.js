require('../src/config/env');

const { randomUUID } = require('crypto');
const prisma = require('../src/config/db');
const {
  createReview,
  listListingReviews,
  updateReview,
  updateReviewStatus,
} = require('../src/controllers/marketplaceReviewController');

const enabled = process.env.RUN_NEON_MARKETPLACE_TESTS === 'true';
const fixtureIds = {
  users: [],
  memberships: [],
  cooperatives: [],
  batches: [],
  listings: [],
  orders: [],
  reviews: [],
};

function responseCapture() {
  const response = {
    statusCode: 200,
    body: undefined,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
  return response;
}

async function invoke(controller, request) {
  const response = responseCapture();
  await controller(request, response, (error) => {
    throw error;
  });
  return response;
}

async function createOrder({ listingId, buyerId, status = 'COMPLETED', completedAt = new Date() }) {
  const order = await prisma.order.create({
    data: {
      listingId,
      buyerId,
      quantityKg: 1,
      totalPrice: 100,
      status,
      completedAt,
    },
  });
  fixtureIds.orders.push(order.id);
  return order;
}

(enabled ? describe : describe.skip)('Neon marketplace review integration', () => {
  jest.setTimeout(30000);

  let buyer;
  let otherBuyer;
  let cooperativeMember;
  let cooperative;
  let listing;
  let validOrder;
  let review;

  beforeAll(async () => {
    const databaseUrl = process.env.DATABASE_URL;
    if (!databaseUrl) throw new Error('DATABASE_URL is required for the Neon review tests');
    const databaseHost = new URL(databaseUrl).hostname;
    if (!databaseHost.endsWith('.neon.tech')) {
      throw new Error('Neon review tests require a Neon DATABASE_URL');
    }

    await prisma.$connect();
    const suffix = randomUUID().replace(/-/g, '');
    cooperative = await prisma.cooperative.create({
      data: {
        name: `Review integration ${suffix}`,
        village: 'Test village',
        walletAddress: `0x${suffix.slice(0, 40)}`,
      },
    });
    fixtureIds.cooperatives.push(cooperative.id);

    buyer = await prisma.user.create({
      data: { name: 'Review Buyer', phone: `91${suffix.slice(0, 10)}`, role: 'BUYER' },
    });
    fixtureIds.users.push(buyer.id);
    otherBuyer = await prisma.user.create({
      data: { name: 'Other Buyer', phone: `92${suffix.slice(0, 10)}`, role: 'BUYER' },
    });
    fixtureIds.users.push(otherBuyer.id);
    cooperativeMember = await prisma.user.create({
      data: {
        name: 'Cooperative Member',
        phone: `93${suffix.slice(0, 10)}`,
        role: 'BUYER',
      },
    });
    fixtureIds.users.push(cooperativeMember.id);

    const membership = await prisma.cooperativeMembership.create({
      data: { cooperativeId: cooperative.id, userId: cooperativeMember.id },
    });
    fixtureIds.memberships.push(membership.id);

    const batch = await prisma.honeyBatch.create({
      data: {
        batchId: `REVIEW-${suffix}`,
        cooperativeId: cooperative.id,
        village: 'Test village',
        harvestDate: new Date(),
        moistureContent: 17,
        weightKg: 20,
      },
    });
    fixtureIds.batches.push(batch.id);
    listing = await prisma.listing.create({
      data: {
        batchId: batch.id,
        cooperativeId: cooperative.id,
        quantityKg: 20,
        pricePerKg: 100,
        description: 'Review integration fixture',
      },
    });
    fixtureIds.listings.push(listing.id);
    validOrder = await createOrder({ listingId: listing.id, buyerId: buyer.id });
  });

  afterAll(async () => {
    if (!enabled) return;

    if (fixtureIds.reviews.length) {
      await prisma.reviewReport.deleteMany({
        where: { reviewId: { in: fixtureIds.reviews } },
      });
      await prisma.reviewReply.deleteMany({
        where: { reviewId: { in: fixtureIds.reviews } },
      });
      await prisma.review.deleteMany({
        where: { id: { in: fixtureIds.reviews } },
      });
    }
    if (fixtureIds.orders.length) {
      await prisma.orderIssue.deleteMany({
        where: { orderId: { in: fixtureIds.orders } },
      });
      await prisma.order.deleteMany({ where: { id: { in: fixtureIds.orders } } });
    }
    if (fixtureIds.listings.length) {
      await prisma.listing.deleteMany({ where: { id: { in: fixtureIds.listings } } });
    }
    if (fixtureIds.batches.length) {
      await prisma.honeyBatch.deleteMany({ where: { id: { in: fixtureIds.batches } } });
    }
    if (fixtureIds.memberships.length) {
      await prisma.cooperativeMembership.deleteMany({
        where: { id: { in: fixtureIds.memberships } },
      });
    }
    if (fixtureIds.users.length) {
      await prisma.user.deleteMany({ where: { id: { in: fixtureIds.users } } });
    }
    if (fixtureIds.cooperatives.length) {
      await prisma.cooperative.deleteMany({
        where: { id: { in: fixtureIds.cooperatives } },
      });
    }
    await prisma.$disconnect();
  });

  test('enforces review eligibility and keeps rating totals transactional', async () => {
    const created = await invoke(createReview, {
      params: { id: String(validOrder.id) },
      user: { id: buyer.id, role: 'BUYER' },
      body: { rating: 5, comment: 'Verified review' },
    });
    expect(created.statusCode).toBe(201);
    review = await prisma.review.findUnique({ where: { orderId: validOrder.id } });
    fixtureIds.reviews.push(review.id);
    expect(await prisma.listing.findUnique({ where: { id: listing.id } })).toMatchObject({
      ratingCount: 1,
      ratingSum: 5,
    });

    const duplicate = await invoke(createReview, {
      params: { id: String(validOrder.id) },
      user: { id: buyer.id, role: 'BUYER' },
      body: { rating: 4 },
    });
    expect(duplicate.statusCode).toBe(409);

    const otherBuyerOrder = await createOrder({
      listingId: listing.id,
      buyerId: otherBuyer.id,
    });
    const wrongOwner = await invoke(createReview, {
      params: { id: String(otherBuyerOrder.id) },
      user: { id: buyer.id, role: 'BUYER' },
      body: { rating: 4 },
    });
    expect(wrongOwner.statusCode).toBe(404);

    const memberOrder = await createOrder({
      listingId: listing.id,
      buyerId: cooperativeMember.id,
    });
    const memberReview = await invoke(createReview, {
      params: { id: String(memberOrder.id) },
      user: { id: cooperativeMember.id, role: 'BUYER' },
      body: { rating: 4 },
    });
    expect(memberReview.statusCode).toBe(403);

    const pendingOrder = await createOrder({
      listingId: listing.id,
      buyerId: buyer.id,
      status: 'PENDING',
      completedAt: null,
    });
    const pendingReview = await invoke(createReview, {
      params: { id: String(pendingOrder.id) },
      user: { id: buyer.id, role: 'BUYER' },
      body: { rating: 4 },
    });
    expect(pendingReview.statusCode).toBe(409);

    const expiredOrder = await createOrder({
      listingId: listing.id,
      buyerId: buyer.id,
      completedAt: new Date(Date.now() - 31 * 24 * 60 * 60 * 1000),
    });
    const expiredReview = await invoke(createReview, {
      params: { id: String(expiredOrder.id) },
      user: { id: buyer.id, role: 'BUYER' },
      body: { rating: 4 },
    });
    expect(expiredReview.statusCode).toBe(410);

    const edited = await invoke(updateReview, {
      params: { id: String(review.id) },
      user: { id: buyer.id, role: 'BUYER' },
      body: { rating: 3 },
    });
    expect(edited.statusCode).toBe(200);
    expect(await prisma.listing.findUnique({ where: { id: listing.id } })).toMatchObject({
      ratingCount: 1,
      ratingSum: 3,
    });

    const cooperativeHide = await invoke(updateReviewStatus, {
      params: { id: String(review.id) },
      user: { id: cooperativeMember.id, role: 'COOPERATIVE_STAFF' },
      body: { status: 'HIDDEN' },
    });
    expect(cooperativeHide.statusCode).toBe(403);

    const hidden = await invoke(updateReviewStatus, {
      params: { id: String(review.id) },
      user: { id: 1, role: 'ADMIN' },
      body: { status: 'HIDDEN' },
    });
    expect(hidden.statusCode).toBe(200);
    expect(await prisma.cooperative.findUnique({ where: { id: cooperative.id } })).toMatchObject({
      ratingCount: 0,
      ratingSum: 0,
    });

    const publicReviews = await invoke(listListingReviews, {
      params: { id: String(listing.id) },
      query: {},
    });
    expect(publicReviews.body.data.reviews).toHaveLength(0);
    expect(publicReviews.body.data.ratingCount).toBe(0);
  });
});
