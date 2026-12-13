const prisma = require('../config/db');

const REVIEW_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;
const REVIEW_EDIT_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
const REVIEW_STATUSES = ['PUBLISHED', 'FLAGGED', 'HIDDEN'];
const REPORT_REASONS = ['FAKE', 'SPAM', 'ABUSIVE', 'OFF_TOPIC', 'OTHER'];
const ISSUE_TYPES = [
  'NOT_AS_DESCRIBED',
  'NOT_DELIVERED',
  'DAMAGED',
  'BATCH_MISMATCH',
  'OTHER',
];
const ISSUE_STATUSES = ['OPEN', 'INVESTIGATING', 'RESOLVED', 'DISMISSED'];
const ISSUE_TRANSITIONS = {
  OPEN: ['INVESTIGATING', 'RESOLVED', 'DISMISSED'],
  INVESTIGATING: ['RESOLVED', 'DISMISSED'],
  RESOLVED: [],
  DISMISSED: [],
};

function parsePositiveInteger(value) {
  if (!['number', 'string'].includes(typeof value) || String(value).trim() === '') {
    return null;
  }
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

function sanitizeText(value) {
  return value
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/[ \t]+/g, ' ')
    .trim();
}

function parsePagination(query, defaultLimit = 20) {
  const page = query.page === undefined ? 1 : parsePositiveInteger(query.page);
  const limit =
    query.limit === undefined ? defaultLimit : parsePositiveInteger(query.limit);
  if (!page || !limit || !Number.isSafeInteger(page) || limit > 100) return null;
  const skip = (page - 1) * limit;
  if (!Number.isSafeInteger(skip)) return null;
  return { page, limit, skip, take: limit };
}

function validateRating(value, required = false) {
  if (value === undefined || value === null || value === '') {
    return required
      ? { error: 'rating must be an integer from 1 to 5' }
      : { value: null };
  }
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1 || value > 5) {
    return { error: 'ratings must be integers from 1 to 5' };
  }
  return { value };
}

function validateComment(value) {
  if (value === undefined || value === null || value === '') return { value: null };
  if (typeof value !== 'string') return { error: 'comment must be text' };
  const comment = sanitizeText(value);
  if (comment.length > 500) {
    return { error: 'comment must not exceed 500 characters' };
  }
  return { value: comment || null };
}

function validatePhotoUrl(value) {
  if (value === undefined || value === null || value === '') return { value: null };
  if (typeof value !== 'string' || value.length > 2048) {
    return { error: 'photoUrl must be an HTTPS URL no longer than 2048 characters' };
  }
  const normalized = value.trim();
  if (/[\u0000-\u001F\u007F]/.test(normalized)) {
    return { error: 'photoUrl must be an HTTPS URL' };
  }
  try {
    const url = new URL(normalized);
    if (url.protocol !== 'https:' || !url.hostname) {
      return { error: 'photoUrl must be an HTTPS URL' };
    }
  } catch {
    return { error: 'photoUrl must be an HTTPS URL' };
  }
  return { value: normalized };
}

function getPublicReviewerName(name) {
  const parts = typeof name === 'string' ? name.trim().split(/\s+/).filter(Boolean) : [];
  if (parts.length === 0) return 'Verified buyer';
  return parts.length === 1
    ? parts[0]
    : `${parts[0]} ${parts[parts.length - 1][0]}.`;
}

function toPublicReview(review) {
  return {
    id: review.id,
    rating: review.rating,
    qualityRating: review.qualityRating,
    accuracyRating: review.accuracyRating,
    deliveryRating: review.deliveryRating,
    comment: review.comment,
    photoUrl: review.photoUrl,
    createdAt: review.createdAt,
    editedAt: review.editedAt,
    reviewerName: getPublicReviewerName(review.buyer?.name),
    reply: review.reply
      ? { body: review.reply.body, createdAt: review.reply.createdAt }
      : null,
  };
}

function buildReviewData(body, { requiredRating = false, partial = false } = {}) {
  const data = {};
  const fields = [
    ['rating', true],
    ['qualityRating', false],
    ['accuracyRating', false],
    ['deliveryRating', false],
  ];

  for (const [field, required] of fields) {
    if (partial && !Object.prototype.hasOwnProperty.call(body, field)) continue;
    if (!partial && field !== 'rating' && !Object.prototype.hasOwnProperty.call(body, field)) {
      continue;
    }
    const result = validateRating(body[field], required && requiredRating);
    if (result.error) return { error: result.error };
    data[field] = result.value;
  }

  if (!partial || Object.prototype.hasOwnProperty.call(body, 'comment')) {
    const result = validateComment(body.comment);
    if (result.error) return { error: result.error };
    data.comment = result.value;
  }
  if (!partial || Object.prototype.hasOwnProperty.call(body, 'photoUrl')) {
    const result = validatePhotoUrl(body.photoUrl);
    if (result.error) return { error: result.error };
    data.photoUrl = result.value;
  }

  return { data };
}

async function updateRatingTotals(client, review, countDelta, ratingDelta) {
  if (!countDelta && !ratingDelta) return;
  await Promise.all([
    client.listing.update({
      where: { id: review.listingId },
      data: {
        ratingCount: { increment: countDelta },
        ratingSum: { increment: ratingDelta },
      },
    }),
    client.cooperative.update({
      where: { id: review.cooperativeId },
      data: {
        ratingCount: { increment: countDelta },
        ratingSum: { increment: ratingDelta },
      },
    }),
  ]);
}

async function listListingReviews(req, res, next) {
  try {
    const listingId = parsePositiveInteger(req.params.id);
    if (!listingId) {
      return res.status(400).json({
        success: false,
        message: 'Listing id must be a positive integer',
      });
    }

    const listing = await prisma.listing.findUnique({
      where: { id: listingId },
      select: { id: true, ratingCount: true, ratingSum: true },
    });
    if (!listing) {
      return res.status(404).json({ success: false, message: 'Listing not found' });
    }

    const query = req.query || {};
    const pagination = parsePagination(query);
    if (!pagination) {
      return res.status(400).json({
        success: false,
        message: 'page must be a positive integer and limit must be from 1 to 100',
      });
    }
    const sortOrders = {
      newest: [{ createdAt: 'desc' }, { id: 'desc' }],
      recent: [{ createdAt: 'desc' }, { id: 'desc' }],
      oldest: [{ createdAt: 'asc' }, { id: 'asc' }],
      highest: [{ rating: 'desc' }, { createdAt: 'desc' }, { id: 'desc' }],
      lowest: [{ rating: 'asc' }, { createdAt: 'desc' }, { id: 'desc' }],
    };
    const sort = query.sort || 'newest';
    if (!Object.prototype.hasOwnProperty.call(sortOrders, sort)) {
      return res.status(400).json({
        success: false,
        message: 'sort must be newest, oldest, highest, or lowest',
      });
    }

    const where = { listingId, status: 'PUBLISHED' };
    const [reviews, ratings, aspectAverages, total] = await Promise.all([
      prisma.review.findMany({
        where,
        include: {
          buyer: { select: { name: true } },
          reply: { select: { body: true, createdAt: true } },
        },
        orderBy: sortOrders[sort],
        skip: pagination.skip,
        take: pagination.take,
      }),
      prisma.review.groupBy({
        by: ['rating'],
        where,
        _count: { rating: true },
      }),
      prisma.review.aggregate({
        where,
        _avg: {
          qualityRating: true,
          accuracyRating: true,
          deliveryRating: true,
        },
      }),
      prisma.review.count({ where }),
    ]);

    const count = listing.ratingCount;
    const average = count > 0 ? listing.ratingSum / count : null;
    res.json({
      success: true,
      data: {
        count,
        ratingCount: count,
        average,
        ratingAverage: average,
        distribution: Object.fromEntries(
          ratings.map((rating) => [rating.rating, rating._count.rating])
        ),
        aspects: aspectAverages._avg,
        reviews: reviews.map(toPublicReview),
        pagination: {
          page: pagination.page,
          limit: pagination.limit,
          total,
          totalPages: Math.ceil(total / pagination.limit),
          sort,
        },
      },
    });
  } catch (err) {
    next(err);
  }
}

async function listMyReviews(req, res, next) {
  try {
    const reviews = await prisma.review.findMany({
      where: { buyerId: req.user.id },
      select: {
        id: true,
        orderId: true,
        listingId: true,
        rating: true,
        qualityRating: true,
        accuracyRating: true,
        deliveryRating: true,
        comment: true,
        photoUrl: true,
        status: true,
        editedAt: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ success: true, data: reviews });
  } catch (err) {
    next(err);
  }
}

async function createReview(req, res, next) {
  try {
    if (req.user.role !== 'BUYER') {
      return res.status(403).json({ success: false, message: 'Only buyers can review orders' });
    }

    const body = req.body || {};
    const orderId = parsePositiveInteger(req.params?.id ?? body.orderId);
    if (!orderId) {
      return res.status(400).json({
        success: false,
        message: 'orderId must be a positive integer',
      });
    }

    const validated = buildReviewData(body, { requiredRating: true });
    if (validated.error) {
      return res.status(400).json({ success: false, message: validated.error });
    }

    const now = new Date();
    const result = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Order" WHERE "id" = ${orderId} FOR UPDATE`;
      const order = await tx.order.findFirst({
        where: { id: orderId, buyerId: req.user.id },
        select: {
          id: true,
          buyerId: true,
          status: true,
          completedAt: true,
          listing: { select: { id: true, batchId: true, cooperativeId: true } },
        },
      });
      if (!order) return { error: { status: 404, message: 'Order not found' } };
      if (order.status !== 'COMPLETED' || !order.completedAt) {
        return {
          error: {
            status: 409,
            message: 'A review is available only after receipt is confirmed',
          },
        };
      }

      const reviewAge = now.getTime() - new Date(order.completedAt).getTime();
      if (reviewAge < 0 || reviewAge > REVIEW_WINDOW_MS) {
        return {
          error: { status: 410, message: 'The 30-day review window has closed' },
        };
      }

      const membership = await tx.cooperativeMembership.findUnique({
        where: { userId: req.user.id },
        select: { cooperativeId: true },
      });
      if (membership?.cooperativeId === order.listing.cooperativeId) {
        return {
          error: {
            status: 403,
            message: 'Cooperative members cannot review their own cooperative',
          },
        };
      }

      const existing = await tx.review.findUnique({ where: { orderId } });
      if (existing) {
        return { error: { status: 409, message: 'This order already has a review' } };
      }

      const review = await tx.review.create({
        data: {
          orderId,
          listingId: order.listing.id,
          batchId: order.listing.batchId,
          cooperativeId: order.listing.cooperativeId,
          buyerId: req.user.id,
          ...validated.data,
        },
        include: {
          buyer: { select: { name: true } },
          reply: { select: { body: true, createdAt: true } },
        },
      });

      await updateRatingTotals(tx, review, 1, review.rating);
      return { review };
    });

    if (result.error) {
      return res.status(result.error.status).json({
        success: false,
        message: result.error.message,
      });
    }

    return res.status(201).json({
      success: true,
      data: toPublicReview(result.review),
    });
  } catch (err) {
    if (err.code === 'P2002') {
      return res.status(409).json({ success: false, message: 'This order already has a review' });
    }
    return next(err);
  }
}

async function updateReview(req, res, next) {
  try {
    if (req.user.role !== 'BUYER') {
      return res.status(403).json({ success: false, message: 'Only buyers can edit reviews' });
    }

    const id = parsePositiveInteger(req.params.id);
    if (!id) {
      return res.status(400).json({ success: false, message: 'Review id must be a positive integer' });
    }
    const validated = buildReviewData(req.body || {}, { partial: true });
    if (validated.error) {
      return res.status(400).json({ success: false, message: validated.error });
    }
    if (Object.keys(validated.data).length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Provide at least one review field to update',
      });
    }

    const result = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Review" WHERE "id" = ${id} FOR UPDATE`;
      const review = await tx.review.findFirst({
        where: { id, buyerId: req.user.id },
      });
      if (!review) return { error: { status: 404, message: 'Review not found' } };
      if (review.status === 'HIDDEN') {
        return { error: { status: 409, message: 'Hidden reviews cannot be edited' } };
      }

      const editAge = Date.now() - new Date(review.createdAt).getTime();
      if (editAge < 0 || editAge > REVIEW_EDIT_WINDOW_MS) {
        return { error: { status: 403, message: 'The 7-day review edit window has closed' } };
      }

      const updated = await tx.review.update({
        where: { id },
        data: { ...validated.data, editedAt: new Date() },
        include: {
          buyer: { select: { name: true } },
          reply: { select: { body: true, createdAt: true } },
        },
      });
      if (review.status === 'PUBLISHED' && validated.data.rating !== undefined) {
        await updateRatingTotals(
          tx,
          review,
          0,
          validated.data.rating - review.rating
        );
      }
      return { review: updated };
    });

    if (result.error) {
      return res.status(result.error.status).json({
        success: false,
        message: result.error.message,
      });
    }
    return res.json({ success: true, data: toPublicReview(result.review) });
  } catch (err) {
    return next(err);
  }
}

async function reportReview(req, res, next) {
  try {
    const id = parsePositiveInteger(req.params.id);
    if (!id) {
      return res.status(400).json({ success: false, message: 'Review id must be a positive integer' });
    }
    const { reason, note } = req.body || {};
    if (!REPORT_REASONS.includes(reason)) {
      return res.status(400).json({ success: false, message: 'Invalid report reason' });
    }
    if (note !== undefined && note !== null && typeof note !== 'string') {
      return res.status(400).json({ success: false, message: 'Report note must be text' });
    }
    const normalizedNote =
      typeof note === 'string' ? sanitizeText(note) || null : null;
    if (normalizedNote && normalizedNote.length > 500) {
      return res.status(400).json({ success: false, message: 'Report note must not exceed 500 characters' });
    }

    const result = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Review" WHERE "id" = ${id} FOR UPDATE`;
      const review = await tx.review.findUnique({ where: { id } });
      if (!review || review.status === 'HIDDEN') {
        return { error: { status: 404, message: 'Review not found' } };
      }
      if (review.buyerId === req.user.id) {
        return { error: { status: 400, message: 'You cannot report your own review' } };
      }

      const report = await tx.reviewReport.create({
        data: {
          reviewId: id,
          reporterId: req.user.id,
          reason,
          note: normalizedNote,
        },
      });
      if (review.status === 'PUBLISHED') {
        await tx.review.update({
          where: { id },
          data: { status: 'FLAGGED' },
        });
        await updateRatingTotals(tx, review, -1, -review.rating);
      }
      return { report };
    });

    if (result.error) {
      return res.status(result.error.status).json({
        success: false,
        message: result.error.message,
      });
    }
    return res.status(201).json({ success: true, data: result.report });
  } catch (err) {
    if (err.code === 'P2002') {
      return res.status(409).json({
        success: false,
        message: 'You have already reported this review',
      });
    }
    return next(err);
  }
}

async function replyToReview(req, res, next) {
  try {
    const id = parsePositiveInteger(req.params.id);
    if (!id) {
      return res.status(400).json({ success: false, message: 'Review id must be a positive integer' });
    }
    if (typeof req.body?.body !== 'string' || !sanitizeText(req.body.body)) {
      return res.status(400).json({ success: false, message: 'Reply body is required' });
    }
    const body = sanitizeText(req.body.body);
    if (body.length > 2000) {
      return res.status(400).json({ success: false, message: 'Reply must not exceed 2000 characters' });
    }

    const review = await prisma.review.findUnique({
      where: { id },
      select: { id: true, cooperativeId: true, status: true },
    });
    if (!review || review.status !== 'PUBLISHED') {
      return res.status(404).json({ success: false, message: 'Published review not found' });
    }
    if (review.cooperativeId !== req.cooperativeMembership.cooperativeId) {
      return res.status(403).json({ success: false, message: 'You cannot reply to this review' });
    }
    const existing = await prisma.reviewReply.findUnique({ where: { reviewId: id } });
    if (existing) {
      return res.status(409).json({ success: false, message: 'This review already has a cooperative reply' });
    }

    const reply = await prisma.reviewReply.create({
      data: {
        reviewId: id,
        cooperativeId: review.cooperativeId,
        body,
      },
    });
    return res.status(201).json({ success: true, data: reply });
  } catch (err) {
    if (err.code === 'P2002') {
      return res.status(409).json({
        success: false,
        message: 'This review already has a cooperative reply',
      });
    }
    return next(err);
  }
}

async function listFlaggedReviews(req, res, next) {
  try {
    const reviews = await prisma.review.findMany({
      where: { status: 'FLAGGED' },
      include: {
        buyer: { select: { id: true, name: true } },
        listing: { select: { id: true, description: true } },
        batch: { select: { batchId: true } },
        cooperative: { select: { id: true, name: true } },
        reports: {
          where: { resolved: false },
          include: { reporter: { select: { id: true, name: true } } },
          orderBy: { createdAt: 'desc' },
        },
      },
      orderBy: { createdAt: 'asc' },
      take: 100,
    });
    return res.json({ success: true, data: reviews });
  } catch (err) {
    return next(err);
  }
}

async function listAdminReviewReports(req, res, next) {
  try {
    if (req.user.role !== 'ADMIN') {
      return res.status(403).json({
        success: false,
        message: 'Only administrators can list review reports',
      });
    }

    const query = req.query || {};
    const pagination = parsePagination(query, 50);
    if (!pagination) {
      return res.status(400).json({
        success: false,
        message: 'page must be a positive integer and limit must be from 1 to 100',
      });
    }
    const where = {};
    if (query.resolved === 'true') where.resolved = true;
    else if (query.resolved === 'false' || query.resolved === undefined) {
      where.resolved = false;
    } else if (query.resolved !== 'all') {
      return res.status(400).json({
        success: false,
        message: 'resolved must be true, false, or all',
      });
    }

    const [reports, total] = await Promise.all([
      prisma.reviewReport.findMany({
        where,
        include: {
          reporter: { select: { id: true, name: true } },
          review: {
            select: {
              id: true,
              rating: true,
              comment: true,
              status: true,
              listing: { select: { id: true } },
              cooperative: { select: { id: true, name: true } },
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip: pagination.skip,
        take: pagination.take,
      }),
      prisma.reviewReport.count({ where }),
    ]);

    return res.json({
      success: true,
      data: reports,
      pagination: {
        page: pagination.page,
        limit: pagination.limit,
        total,
        totalPages: Math.ceil(total / pagination.limit),
      },
    });
  } catch (err) {
    return next(err);
  }
}

async function listAdminOrderIssues(req, res, next) {
  try {
    if (req.user.role !== 'ADMIN') {
      return res.status(403).json({
        success: false,
        message: 'Only administrators can list order issues',
      });
    }

    const query = req.query || {};
    const pagination = parsePagination(query, 50);
    if (!pagination) {
      return res.status(400).json({
        success: false,
        message: 'page must be a positive integer and limit must be from 1 to 100',
      });
    }
    const where = {};
    if (query.status !== undefined) {
      if (!ISSUE_STATUSES.includes(query.status)) {
        return res.status(400).json({ success: false, message: 'Invalid issue status' });
      }
      where.status = query.status;
    }
    if (query.type !== undefined) {
      if (!ISSUE_TYPES.includes(query.type)) {
        return res.status(400).json({ success: false, message: 'Invalid issue type' });
      }
      where.type = query.type;
    }

    const [issues, total] = await Promise.all([
      prisma.orderIssue.findMany({
        where,
        include: {
          reporter: { select: { id: true, name: true } },
          order: {
            select: {
              id: true,
              status: true,
              listing: {
                select: {
                  id: true,
                  cooperative: { select: { id: true, name: true } },
                },
              },
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip: pagination.skip,
        take: pagination.take,
      }),
      prisma.orderIssue.count({ where }),
    ]);

    return res.json({
      success: true,
      data: issues,
      pagination: {
        page: pagination.page,
        limit: pagination.limit,
        total,
        totalPages: Math.ceil(total / pagination.limit),
      },
    });
  } catch (err) {
    return next(err);
  }
}

async function updateReviewStatus(req, res, next) {
  try {
    if (req.user.role !== 'ADMIN') {
      return res.status(403).json({ success: false, message: 'Only administrators can moderate reviews' });
    }
    const id = parsePositiveInteger(req.params.id);
    if (!id) {
      return res.status(400).json({ success: false, message: 'Review id must be a positive integer' });
    }
    const { status } = req.body || {};
    if (!['PUBLISHED', 'HIDDEN'].includes(status)) {
      return res.status(400).json({
        success: false,
        message: 'Review status must be PUBLISHED or HIDDEN',
      });
    }

    const result = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Review" WHERE "id" = ${id} FOR UPDATE`;
      const review = await tx.review.findUnique({ where: { id } });
      if (!review) return { error: { status: 404, message: 'Review not found' } };
      if (review.status === status) return { review };

      const updated = await tx.review.update({
        where: { id },
        data: { status },
      });
      const wasPublished = review.status === 'PUBLISHED';
      const willBePublished = status === 'PUBLISHED';
      if (wasPublished !== willBePublished) {
        const direction = willBePublished ? 1 : -1;
        await updateRatingTotals(
          tx,
          review,
          direction,
          direction * review.rating
        );
      }
      await tx.reviewReport.updateMany({
        where: { reviewId: id, resolved: false },
        data: { resolved: true },
      });
      return { review: updated };
    });

    if (result.error) {
      return res.status(result.error.status).json({
        success: false,
        message: result.error.message,
      });
    }
    return res.json({ success: true, data: result.review });
  } catch (err) {
    return next(err);
  }
}

async function createOrderIssue(req, res, next) {
  try {
    const orderId = parsePositiveInteger(req.params.id);
    if (!orderId) {
      return res.status(400).json({ success: false, message: 'Order id must be a positive integer' });
    }
    if (req.user.role !== 'BUYER') {
      return res.status(403).json({ success: false, message: 'Only buyers can report order issues' });
    }
    const { type, description } = req.body || {};
    if (!ISSUE_TYPES.includes(type)) {
      return res.status(400).json({ success: false, message: 'Invalid order issue type' });
    }
    if (typeof description !== 'string' || !description.trim()) {
      return res.status(400).json({ success: false, message: 'Issue description is required' });
    }
    const normalizedDescription = sanitizeText(description);
    if (normalizedDescription.length > 2000) {
      return res.status(400).json({
        success: false,
        message: 'Issue description must not exceed 2000 characters',
      });
    }

    const result = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Order" WHERE "id" = ${orderId} FOR UPDATE`;
      const order = await tx.order.findFirst({
        where: { id: orderId, buyerId: req.user.id },
        select: { id: true },
      });
      if (!order) return { error: { status: 404, message: 'Order not found' } };
      const issue = await tx.orderIssue.create({
        data: {
          orderId,
          reporterId: req.user.id,
          type,
          description: normalizedDescription,
        },
      });
      return { issue };
    });

    if (result.error) {
      return res.status(result.error.status).json({
        success: false,
        message: result.error.message,
      });
    }
    return res.status(201).json({ success: true, data: result.issue });
  } catch (err) {
    return next(err);
  }
}

async function listOrderIssues(req, res, next) {
  try {
    const orderId = parsePositiveInteger(req.params.id);
    if (!orderId) {
      return res.status(400).json({ success: false, message: 'Order id must be a positive integer' });
    }
    const where = { id: orderId };
    if (req.user.role === 'BUYER') {
      where.buyerId = req.user.id;
    } else if (req.user.role === 'COOPERATIVE_STAFF') {
      if (!req.cooperativeMembership?.isActive) {
        return res.status(403).json({ success: false, message: 'Active cooperative membership is required' });
      }
      where.listing = { cooperativeId: req.cooperativeMembership.cooperativeId };
    } else if (req.user.role !== 'ADMIN') {
      return res.status(403).json({ success: false, message: 'You cannot view this order issue' });
    }

    const order = await prisma.order.findFirst({
      where,
      select: { id: true },
    });
    if (!order) return res.status(404).json({ success: false, message: 'Order not found' });

    const issues = await prisma.orderIssue.findMany({
      where: { orderId },
      orderBy: { createdAt: 'desc' },
    });
    return res.json({ success: true, data: issues });
  } catch (err) {
    return next(err);
  }
}

async function updateOrderIssue(req, res, next) {
  try {
    const id = parsePositiveInteger(req.params.issueId);
    if (!id) {
      return res.status(400).json({ success: false, message: 'Issue id must be a positive integer' });
    }
    const { status, resolution } = req.body || {};
    if (!ISSUE_STATUSES.includes(status) || status === 'OPEN') {
      return res.status(400).json({ success: false, message: 'Invalid issue status' });
    }
    if (resolution !== undefined && resolution !== null && typeof resolution !== 'string') {
      return res.status(400).json({ success: false, message: 'Resolution must be text' });
    }
    const normalizedResolution =
      typeof resolution === 'string' ? sanitizeText(resolution) || null : null;
    if (normalizedResolution && normalizedResolution.length > 2000) {
      return res.status(400).json({ success: false, message: 'Resolution must not exceed 2000 characters' });
    }
    if (['RESOLVED', 'DISMISSED'].includes(status) && !normalizedResolution) {
      return res.status(400).json({
        success: false,
        message: 'A resolution note is required to close an issue',
      });
    }

    const result = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "OrderIssue" WHERE "id" = ${id} FOR UPDATE`;
      const issue = await tx.orderIssue.findUnique({
        where: { id },
        include: {
          order: { include: { listing: { select: { cooperativeId: true } } } },
        },
      });
      if (!issue) return { error: { status: 404, message: 'Order issue not found' } };
      if (
        req.user.role === 'COOPERATIVE_STAFF' &&
        issue.order.listing.cooperativeId !== req.cooperativeMembership?.cooperativeId
      ) {
        return { error: { status: 403, message: 'You cannot update this order issue' } };
      }
      if (!['ADMIN', 'COOPERATIVE_STAFF'].includes(req.user.role)) {
        return { error: { status: 403, message: 'You cannot update this order issue' } };
      }
      if (issue.status === status) return { issue };
      if (!ISSUE_TRANSITIONS[issue.status].includes(status)) {
        return {
          error: {
            status: 409,
            message: `Issue cannot move from ${issue.status} to ${status}`,
          },
        };
      }

      const terminal = ['RESOLVED', 'DISMISSED'].includes(status);
      const updated = await tx.orderIssue.update({
        where: { id },
        data: {
          status,
          resolution: normalizedResolution,
          resolvedAt: terminal ? new Date() : null,
        },
      });
      return { issue: updated };
    });

    if (result.error) {
      return res.status(result.error.status).json({
        success: false,
        message: result.error.message,
      });
    }
    return res.json({ success: true, data: result.issue });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  createOrderIssue,
  createReview,
  listAdminOrderIssues,
  listAdminReviewReports,
  listFlaggedReviews,
  listListingReviews,
  listMyReviews,
  listOrderIssues,
  replyToReview,
  reportReview,
  updateOrderIssue,
  updateReview,
  updateReviewStatus,
};
