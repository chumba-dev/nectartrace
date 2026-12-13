const prisma = require('../config/db');
const blockchain = require('../config/blockchain');
const logger = require('../utils/logger');
const { randomUUID } = require('crypto');
const QRCode = require('qrcode');
const { validateBatchInput } = require('../utils/batchValidation');
const { computeLotIdsHash } = require('../utils/lotIdsHash');

function dateOnly(value) {
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString().slice(0, 10);
}

function compareBatchRecords(onChain, batch) {
  if (!onChain || !batch || !batch.cooperative || !batch.lotIdsHash) {
    return {
      matches: false,
      lotIdsHashMatches: false,
      recomputedLotIdsHash: null,
    };
  }

  const recomputedLotIdsHash = batch.offers.length
    ? computeLotIdsHash(batch.offers.map((offer) => offer.id))
    : null;

  const databaseMoisture = Number(batch.moistureContent);
  const databaseWeightKg = Number(batch.weightKg);
  const chainMoisture = Number(onChain.moisturePercent);
  const chainWeightKg = Number(onChain.weightKg);

  const lotIdsHashMatches = Boolean(
    recomputedLotIdsHash
      && batch.lotIdsHash.toLowerCase() === recomputedLotIdsHash
      && onChain.lotIdsHash.toLowerCase() === recomputedLotIdsHash
  );
  const fieldsMatch = onChain.batchId === batch.batchId
    && onChain.village === batch.village
    && onChain.cooperativeName === batch.cooperative.name
    && Number.isFinite(databaseMoisture)
    && Number.isFinite(chainMoisture)
    && Math.round(databaseMoisture * 10) === Math.round(chainMoisture * 10)
    && Number.isFinite(databaseWeightKg)
    && Number.isFinite(chainWeightKg)
    && Math.round(databaseWeightKg * 1000) === Math.round(chainWeightKg * 1000)
    && dateOnly(batch.harvestDate) === onChain.harvestDate;

  return {
    matches: fieldsMatch && lotIdsHashMatches,
    lotIdsHashMatches,
    recomputedLotIdsHash,
  };
}

const publicCooperativeSelect = {
  id: true,
  name: true,
  village: true,
  ward: true,
  county: true,
  walletAddress: true,
  registrationNumber: true,
  phone: true,
  isVerified: true,
  createdAt: true,
  updatedAt: true,
};

function parsePositiveInteger(value) {
  if (!['number', 'string'].includes(typeof value) || String(value).trim() === '') return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

function updatedCount(result) {
  return result?.count ?? 0;
}

async function releaseReservation(batchReservationToken, expectedCount) {
  const result = await prisma.offer.updateMany({
    where: { batchReservationToken },
    data: { batchReservationToken: null },
  });
  if (updatedCount(result) !== expectedCount) {
    throw new Error('Reservation release count mismatch');
  }
}

async function resolveBatchCooperative(req) {
  const cooperativeId = req.cooperativeMembership?.cooperativeId;
  const requestedCooperativeId = req.body.cooperativeId === undefined
    ? null
    : parsePositiveInteger(req.body.cooperativeId);

  if (!cooperativeId) {
    return {
      error: {
        status: 403,
        message: 'An active cooperative membership is required',
        code: 'NO_COOPERATIVE',
      },
    };
  }
  if (req.body.cooperativeId !== undefined && requestedCooperativeId !== cooperativeId) {
    return {
      error: {
        status: 403,
        message: 'You can only create batches for your cooperative',
        code: 'COOPERATIVE_SCOPE_DENIED',
      },
    };
  }

  const cooperative = await prisma.cooperative.findUnique({
    where: { id: cooperativeId },
  });
  if (!cooperative) {
    return { error: { status: 404, message: 'Cooperative not found' } };
  }
  if (!cooperative.isVerified) {
    return {
      error: {
        status: 403,
        message: 'A verified cooperative is required to create a batch',
        code: 'COOPERATIVE_NOT_VERIFIED',
      },
    };
  }
  return { cooperative };
}

// POST /api/batches
// Records one aggregate batch commitment for verified, measured offers.
async function createBatch(req, res, next) {
  try {
    const validation = validateBatchInput(req.body);
    if (validation.error) {
      return res.status(400).json({
        success: false,
        message: validation.error,
      });
    }
    const {
      batchId: normalizedBatchId,
      village: normalizedVillage,
      harvestDate: parsedHarvestDate,
      harvestDateText,
      pricePerKg: parsedPrice,
      offerIds,
    } = validation.value;

    const cooperativeResult = await resolveBatchCooperative(req);
    if (cooperativeResult.error) {
      return res.status(cooperativeResult.error.status).json({
        success: false,
        message: cooperativeResult.error.message,
        ...(cooperativeResult.error.code && { code: cooperativeResult.error.code }),
      });
    }
    const { cooperative } = cooperativeResult;

    const existing = await prisma.honeyBatch.findUnique({
      where: { batchId: normalizedBatchId },
    });

    if (existing) {
      return res.status(409).json({
        success: false,
        message: 'Batch ID already exists',
      });
    }

    const documents = await prisma.offer.findMany({
      where: { id: { in: offerIds } },
      select: {
        id: true,
        cooperativeId: true,
        status: true,
        weighedKg: true,
        moisturePercent: true,
        batchId: true,
        batchReservationToken: true,
      },
    });
    const offersById = new Map(documents.map((offer) => [offer.id, offer]));
    if (offersById.size !== offerIds.length || offerIds.some((id) => !offersById.has(id))) {
      return res.status(404).json({
        success: false,
        message: 'One or more requested offers were not found',
        code: 'OFFERS_NOT_FOUND',
      });
    }

    const sortedOfferIds = [...offerIds].sort((left, right) => left - right);
    const offers = sortedOfferIds.map((id) => offersById.get(id));
    if (offers.some((offer) => offer.cooperativeId !== cooperative.id)) {
      return res.status(403).json({
        success: false,
        message: 'All offers must belong to the selected cooperative',
        code: 'OFFER_SCOPE_DENIED',
      });
    }
    if (offers.some((offer) => offer.status !== 'verified')) {
      return res.status(409).json({
        success: false,
        message: 'All offers must have verified status',
        code: 'OFFERS_NOT_VERIFIED',
      });
    }
    if (offers.some((offer) => (
      !Number.isFinite(Number(offer.weighedKg))
      || Number(offer.weighedKg) <= 0
      || !Number.isFinite(Number(offer.moisturePercent))
      || Number(offer.moisturePercent) <= 0
      || Number(offer.moisturePercent) >= 100
    ))) {
      return res.status(409).json({
        success: false,
        message: 'All offers must have positive measured weight and moisture',
        code: 'OFFER_MEASUREMENTS_REQUIRED',
      });
    }
    if (offers.some((offer) => offer.batchId !== null)) {
      return res.status(409).json({
        success: false,
        message: 'One or more offers already belong to a batch',
        code: 'OFFERS_ALREADY_BATCHED',
      });
    }
    if (offers.some((offer) => offer.batchReservationToken !== null)) {
      return res.status(409).json({
        success: false,
        message: 'One or more offers are reserved by another batch request',
        code: 'OFFER_RESERVATION_CONFLICT',
      });
    }

    const weightKg = offers.reduce((sum, offer) => sum + Number(offer.weighedKg), 0);
    const weightedMoistureTotal = offers.reduce(
      (sum, offer) => sum + (Number(offer.weighedKg) * Number(offer.moisturePercent)),
      0
    );
    const weightGrams = Math.round(weightKg * 1000);
    const moisturePercent = weightedMoistureTotal / weightKg;
    if (
      !Number.isFinite(weightKg)
      || weightKg <= 0
      || !Number.isSafeInteger(weightGrams)
      || weightGrams <= 0
      || !Number.isFinite(moisturePercent)
      || moisturePercent <= 0
      || moisturePercent >= 100
    ) {
      return res.status(400).json({
        success: false,
        message: 'Offer measurements cannot be represented safely as a batch',
        code: 'UNSAFE_BATCH_MEASUREMENTS',
      });
    }
    const lotIdsHash = computeLotIdsHash(sortedOfferIds);
    const batchReservationToken = randomUUID();
    const reservation = await prisma.offer.updateMany({
      where: {
        id: { in: sortedOfferIds },
        cooperativeId: cooperative.id,
        status: 'verified',
        batchId: null,
        batchReservationToken: null,
        weighedKg: { gt: 0 },
        moisturePercent: { gt: 0, lt: 100 },
      },
      data: { batchReservationToken },
    });

    const reservationCount = updatedCount(reservation);
    if (reservationCount !== offerIds.length) {
      try {
        await releaseReservation(batchReservationToken, reservationCount);
      } catch (err) {
        logger.error('Batch reservation rollback failed', { batchId: normalizedBatchId });
        return res.status(500).json({
          success: false,
          message: 'Batch reservation requires reconciliation',
          code: 'BATCH_RECONCILIATION_REQUIRED',
        });
      }
      return res.status(409).json({
        success: false,
        message: 'One or more offers changed before they could be reserved',
        code: 'OFFER_RESERVATION_CONFLICT',
      });
    }

    let blockchainResult;
    try {
      blockchainResult = await blockchain.recordBatchOnChain({
        batchId: normalizedBatchId,
        village: normalizedVillage,
        cooperativeName: cooperative.name,
        moisturePercent,
        weightGrams,
        harvestDate: harvestDateText,
        lotIdsHash,
      });
    } catch (err) {
      try {
        await releaseReservation(batchReservationToken, reservationCount);
      } catch (releaseErr) {
        logger.error('Chain failure reservation release failed', { batchId: normalizedBatchId });
        return res.status(500).json({
          success: false,
          message: 'Batch reservation requires reconciliation',
          code: 'BATCH_RECONCILIATION_REQUIRED',
        });
      }
      logger.error('Blockchain batch write failed', { batchId: normalizedBatchId });
      return res.status(502).json({
        success: false,
        message: 'Failed to record batch on blockchain',
      });
    }

    let batch;
    try {
      batch = await prisma.$transaction(async (tx) => {
        const created = await tx.honeyBatch.create({
          data: {
            batchId: normalizedBatchId,
            cooperativeId: cooperative.id,
            village: normalizedVillage,
            harvestDate: parsedHarvestDate,
            moistureContent: moisturePercent,
            weightKg,
            pricePerKg: parsedPrice,
            blockchainTxHash: blockchainResult.txHash,
            blockchainBlock: blockchainResult.blockNumber,
            lotIdsHash,
            createdByUserId: req.user.id,
          },
          include: { cooperative: true },
        });
        const assignment = await tx.offer.updateMany({
          where: {
            id: { in: sortedOfferIds },
            batchReservationToken,
            batchId: null,
          },
          data: {
            batchId: created.id,
            batchReservationToken: null,
          },
        });
        if (assignment.count !== sortedOfferIds.length) {
          throw new Error('Reserved offer assignment count mismatch');
        }
        return created;
      });
    } catch (err) {
      logger.error('Confirmed chain batch was not persisted in PostgreSQL', {
        batchId: normalizedBatchId,
        txHash: blockchainResult.txHash,
      });
      return res.status(500).json({
        success: false,
        message: 'Blockchain confirmed the batch, but database reconciliation is required',
        code: 'BATCH_RECONCILIATION_REQUIRED',
        data: {
          batchId: normalizedBatchId,
          blockchainTxHash: blockchainResult.txHash,
          lotIdsHash,
        },
      });
    }

    logger.info('Batch created', {
      batchId: normalizedBatchId,
      txHash: blockchainResult.txHash,
    });

    res.status(201).json({
      success: true,
      message: 'Batch recorded on blockchain and saved',
      data: {
        batch,
        blockchain: blockchainResult,
      },
    });
  } catch (err) {
    next(err);
  }
}

// GET /api/batches
async function listBatches(req, res, next) {
  try {
    const { status, cooperativeId, village } = req.query;

    const where = {};
    if (status) where.status = status;
    if (cooperativeId) where.cooperativeId = parseInt(cooperativeId);
    if (village) where.village = village;

    const batches = await prisma.honeyBatch.findMany({
      where,
      include: {
        cooperative: {
          select: { id: true, name: true, village: true, walletAddress: true },
        },
        listings: {
          where: { isAvailable: true },
          select: { id: true, quantityKg: true, pricePerKg: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    res.json({
      success: true,
      data: batches,
      count: batches.length,
    });
  } catch (err) {
    next(err);
  }
}

// GET /api/batches/:batchId
async function getBatch(req, res, next) {
  try {
    const { batchId } = req.params;

    const batch = await prisma.honeyBatch.findUnique({
      where: { batchId },
      include: {
        cooperative: { select: publicCooperativeSelect },
        listings: true,
      },
    });

    if (!batch) {
      return res.status(404).json({
        success: false,
        message: 'Batch not found',
      });
    }

    res.json({
      success: true,
      data: batch,
    });
  } catch (err) {
    next(err);
  }
}

// GET /api/batches/:batchId/verify
async function verifyBatch(req, res, next) {
  const { batchId } = req.params;
  let onChain;
  try {
    onChain = await blockchain.getBatchFromChain(batchId);
  } catch (err) {
    logger.error('Public blockchain batch read failed', { batchId });
    return res.status(502).json({
      success: false,
      verified: false,
      message: 'Blockchain verification is temporarily unavailable',
    });
  }

  if (!onChain) {
    return res.json({
      success: true,
      verified: false,
      status: 'not_found',
      message: 'No on-chain record was found for this batch',
      data: { batchId },
    });
  }

  try {
    const batch = await prisma.honeyBatch.findUnique({
      where: { batchId },
      include: {
        cooperative: {
          select: { name: true, village: true, walletAddress: true },
        },
        offers: {
          select: { id: true, farmerId: true, verifiedAt: true },
        },
        listings: {
          select: { id: true, isAvailable: true, createdAt: true },
          orderBy: { createdAt: 'asc' },
        },
      },
    });

    const integrity = compareBatchRecords(onChain, batch);
    const recordMatches = integrity.matches;
    let cooperativeHasRole = null;
    if (batch) {
      try {
        cooperativeHasRole = await blockchain.isCooperative(batch.cooperative.walletAddress);
      } catch (err) {
        logger.error('Public cooperative role check failed', { batchId });
        return res.status(502).json({
          success: false,
          verified: false,
          message: 'Cooperative access status is temporarily unavailable',
        });
      }
    }

    let scanActivity = { count: null, firstScannedAt: null };
    if (batch) {
      await prisma.batchScan.create({ data: { batchId } });
      const scanAggregate = await prisma.batchScan.aggregate({
        where: { batchId },
        _count: { _all: true },
        _min: { scannedAt: true },
      });
      scanActivity = {
        count: scanAggregate._count._all,
        firstScannedAt: scanAggregate._min.scannedAt,
      };
    }

    let receiptBlock = null;
    if (batch && batch.blockchainBlock == null && batch.blockchainTxHash) {
      const receipt = await blockchain.getTransactionMetadata(batch.blockchainTxHash);
      receiptBlock = receipt?.blockNumber ?? null;
    }

    const activeListing = batch?.listings.find((listing) => listing.isAvailable) || null;
    const verifiedAt = batch?.offers
      .map((offer) => offer.verifiedAt)
      .filter(Boolean)
      .sort((left, right) => left - right)
      .at(-1) || null;
    const status = !recordMatches
      ? 'record_changed'
      : cooperativeHasRole
        ? 'verified'
        : 'cooperative_removed';

    return res.json({
      success: true,
      verified: status === 'verified',
      status,
      message: status === 'verified'
        ? 'The on-chain and database records match'
        : status === 'cooperative_removed'
          ? 'The record matches, but the cooperative no longer has recording access'
          : 'The database record does not match the on-chain record',
      data: {
        batchId: onChain.batchId,
        chain: onChain,
        database: batch
          ? {
            batchId: batch.batchId,
            village: batch.village,
            cooperativeName: batch.cooperative.name,
            moisturePercent: batch.moistureContent,
            weightKg: batch.weightKg,
            harvestDate: dateOnly(batch.harvestDate),
            lotIdsHash: batch.lotIdsHash,
          }
          : null,
        recordMatches,
        lotIdsHashMatches: integrity.lotIdsHashMatches,
        recomputedLotIdsHash: integrity.recomputedLotIdsHash,
        cooperative: batch
          ? {
            name: batch.cooperative.name,
            walletAddress: batch.cooperative.walletAddress,
            hasRole: cooperativeHasRole,
          }
          : null,
        transactionHash: batch?.blockchainTxHash || null,
        blockNumber: batch?.blockchainBlock ?? receiptBlock,
        contractAddress: process.env.CONTRACT_ADDRESS || null,
        scanCount: scanActivity.count,
        firstScannedAt: scanActivity.firstScannedAt,
        checkedAt: new Date().toISOString(),
        farmerCount: batch ? new Set(batch.offers.map((offer) => offer.farmerId)).size : null,
        journey: {
          harvestedAt: batch ? dateOnly(batch.harvestDate) : onChain.harvestDate,
          weighedAt: verifiedAt,
          recordedAt: onChain.timestamp,
          listedAt: batch?.listings[0]?.createdAt || null,
        },
        listingId: activeListing?.id || null,
      },
    });
  } catch (err) {
    next(err);
  }
}

// POST /api/batches/:batchId/reports
async function reportSuspiciousJar(req, res, next) {
  try {
    const { batchId } = req.params;
    if (typeof batchId !== 'string' || !batchId.trim() || batchId.length > 120) {
      return res.status(400).json({
        success: false,
        message: 'A valid batch ID is required',
      });
    }

    await prisma.suspiciousJarReport.create({
      data: { batchId: batchId.trim() },
    });

    return res.status(201).json({
      success: true,
      message: 'Thank you. The suspicious jar has been reported.',
    });
  } catch (err) {
    next(err);
  }
}

// GET /api/batches/my
async function getMyBatches(req, res, next) {
  try {
    const batches = await prisma.honeyBatch.findMany({
      where: { cooperativeId: req.cooperativeMembership.cooperativeId },
      orderBy: { createdAt: 'desc' },
    });

    res.json({
      success: true,
      data: batches,
      count: batches.length,
    });
  } catch (err) {
    next(err);
  }
}

// PUT /api/batches/:batchId/status
async function updateStatus(req, res, next) {
  try {
    const { batchId } = req.params;
    const { status } = req.body;

    if (!['AVAILABLE', 'RESERVED', 'SOLD'].includes(status)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid status. Use AVAILABLE, RESERVED, or SOLD',
      });
    }

    const batch = await prisma.honeyBatch.findUnique({ where: { batchId } });
    if (!batch) {
      return res.status(404).json({ success: false, message: 'Batch not found' });
    }

    if (batch.cooperativeId !== req.cooperativeMembership.cooperativeId) {
      return res.status(403).json({
        success: false,
        message: 'You can only update your cooperative\'s batches',
      });
    }

    const updated = await prisma.honeyBatch.update({
      where: { batchId },
      data: { status },
    });

    res.json({
      success: true,
      message: 'Batch status updated',
      data: updated,
    });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  createBatch,
  listBatches,
  getBatch,
  verifyBatch,
  getMyBatches,
  updateStatus,
  getBatchQR,
  reportSuspiciousJar,
};


// GET /api/batches/:batchId/qr
async function getBatchQR(req, res, next) {
  try {
    const { batchId } = req.params;

    // Verify batch exists
    const batch = await prisma.honeyBatch.findUnique({
      where: { batchId },
    });

    if (!batch) {
      return res.status(404).json({
        success: false,
        message: 'Batch not found',
      });
    }

    // Generate QR pointing to frontend verify page
    const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:5173';
    const verifyUrl = `${frontendUrl}/verify?batchId=${batchId}`;

    const qrDataUrl = await QRCode.toDataURL(verifyUrl, {
      width: 400,
      margin: 2,
      color: {
        dark: '#0D0D0D',
        light: '#F5F0E8',
      },
    });

    res.json({
      success: true,
      data: {
        batchId,
        verifyUrl,
        qrDataUrl,
      },
    });
  } catch (err) {
    next(err);
  }
}
