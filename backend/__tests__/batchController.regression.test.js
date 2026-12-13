const mockPrisma = {
  cooperative: { findUnique: jest.fn() },
  honeyBatch: {
    findUnique: jest.fn(),
    create: jest.fn(),
  },
  batchScan: {
    create: jest.fn(),
    aggregate: jest.fn(),
  },
  suspiciousJarReport: {
    create: jest.fn(),
  },
  offer: {
    findMany: jest.fn(),
    updateMany: jest.fn(),
  },
  $transaction: jest.fn(),
};

const mockBlockchain = {
  recordBatchOnChain: jest.fn(),
  getBatchFromChain: jest.fn(),
  isCooperative: jest.fn(),
  getTransactionMetadata: jest.fn(),
};

jest.mock('../src/config/db', () => mockPrisma);
jest.mock('../src/config/blockchain', () => mockBlockchain);
jest.mock('../src/utils/logger', () => ({
  info: jest.fn(),
  warn: jest.fn(),
  error: jest.fn(),
}));

const express = require('express');
const request = require('supertest');
const { computeLotIdsHash } = require('../src/utils/lotIdsHash');
const { createBatch } = require('../src/controllers/batchController');
const batchRouter = require('../src/routes/batches');

const app = express();
app.use(express.json());
app.use('/batches', batchRouter);
app.use((err, req, res, next) => res.status(500).json({ message: err.message }));

const firstOfferId = 2;
const secondOfferId = 11;
const expectedLotIdsHash = computeLotIdsHash([firstOfferId, secondOfferId]);

const validBody = {
  batchId: 'BAR-2026-001',
  village: 'Kabarnet',
  harvestDate: '2026-11-18',
  pricePerKg: 700,
  offerIds: [secondOfferId, firstOfferId],
};

const cooperative = {
  id: 2,
  name: 'Baringo Honey Cooperative',
  isVerified: true,
};

function offer(id, overrides = {}) {
  return {
    id,
    farmerId: 4,
    cooperativeId: 2,
    status: 'verified',
    weighedKg: id === firstOfferId ? 12.345 : 7.655,
    moisturePercent: id === firstOfferId ? 18 : 20,
    batchId: null,
    batchReservationToken: null,
    ...overrides,
  };
}

function createResponse() {
  const res = {};
  res.status = jest.fn(() => res);
  res.json = jest.fn(() => res);
  return res;
}

async function runCreate({ body = validBody, user, cooperativeMembership } = {}) {
  const currentUser = user || { id: 5, role: 'COOPERATIVE_STAFF', cooperativeId: 2 };
  const req = {
    body: { ...body },
    user: currentUser,
    cooperativeMembership: cooperativeMembership === undefined
      ? (currentUser.role === 'COOPERATIVE_STAFF'
        ? { cooperativeId: 2, role: 'OWNER', isActive: true }
        : null)
      : cooperativeMembership,
  };
  const res = createResponse();
  const next = jest.fn();
  await createBatch(req, res, next);
  return { req, res, next };
}

beforeEach(() => {
  jest.resetAllMocks();
  mockPrisma.$transaction.mockImplementation(async (operation) => operation(mockPrisma));
  mockPrisma.cooperative.findUnique.mockResolvedValue(cooperative);
  mockPrisma.honeyBatch.findUnique.mockResolvedValue(null);
  mockPrisma.offer.findMany.mockResolvedValue([
    offer(firstOfferId),
    offer(secondOfferId),
  ]);
  mockPrisma.offer.updateMany.mockResolvedValue({ count: 2 });
  mockBlockchain.recordBatchOnChain.mockResolvedValue({
    txHash: '0xabc',
    blockNumber: 12,
    gasUsed: '123',
  });
  mockBlockchain.isCooperative.mockResolvedValue(true);
  mockBlockchain.getTransactionMetadata.mockResolvedValue({ blockNumber: 12 });
  mockPrisma.batchScan.create.mockResolvedValue({});
  mockPrisma.batchScan.aggregate.mockResolvedValue({
    _count: { _all: 1 },
    _min: { scannedAt: new Date('2026-11-22T06:14:00.000Z') },
  });
  mockPrisma.suspiciousJarReport.create.mockResolvedValue({ id: 1 });
  mockPrisma.honeyBatch.create.mockImplementation(async ({ data }) => ({
    id: 9,
    ...data,
  }));
});

test('manual batch calls without offer IDs fail before database or blockchain work', async () => {
  const { res, next } = await runCreate({
    body: {
      batchId: validBody.batchId,
      village: validBody.village,
      harvestDate: validBody.harvestDate,
      moisturePercent: 18.5,
      weightKg: 120,
    },
  });

  expect(res.status).toHaveBeenCalledWith(400);
  expect(res.json).toHaveBeenCalledWith({
    success: false,
    message: 'offerIds must be a nonempty array of positive integer Offer IDs',
  });
  expect(mockPrisma.cooperative.findUnique).not.toHaveBeenCalled();
  expect(mockPrisma.offer.findMany).not.toHaveBeenCalled();
  expect(mockBlockchain.recordBatchOnChain).not.toHaveBeenCalled();
  expect(next).not.toHaveBeenCalled();
});

test.each([
  ['an invalid batch ID', { batchId: 'batch-1' }, 'batchId must match BAR-YYYY-NNN exactly'],
  [
    'a future harvest date',
    { harvestDate: '2999-01-01' },
    'harvestDate must be a valid date that is not in the future',
  ],
  ['a zero price', { pricePerKg: 0 }, 'pricePerKg must be greater than 0 when supplied'],
  [
    'duplicate offer IDs',
    { offerIds: [firstOfferId, String(firstOfferId)] },
    'Lot IDs must be unique',
  ],
  [
    'an unsafe offer ID',
    { offerIds: [Number.MAX_SAFE_INTEGER + 1] },
    'offerIds must contain only positive safe integer Offer IDs',
  ],
])('rejects %s before reserving offers', async (description, override, message) => {
  const { res } = await runCreate({ body: { ...validBody, ...override } });

  expect(res.status).toHaveBeenCalledWith(400);
  expect(res.json).toHaveBeenCalledWith({ success: false, message });
  expect(mockPrisma.offer.updateMany).not.toHaveBeenCalled();
  expect(mockBlockchain.recordBatchOnChain).not.toHaveBeenCalled();
});

test('requires every requested integer Offer ID to resolve', async () => {
  mockPrisma.offer.findMany.mockResolvedValue([offer(firstOfferId)]);

  const { res } = await runCreate();

  expect(res.status).toHaveBeenCalledWith(404);
  expect(res.json.mock.calls[0][0].code).toBe('OFFERS_NOT_FOUND');
  expect(mockPrisma.offer.updateMany).not.toHaveBeenCalled();
});

test.each([
  [
    'nonverified',
    [offer(firstOfferId, { status: 'delivered' }), offer(secondOfferId)],
    409,
    'OFFERS_NOT_VERIFIED',
  ],
  [
    'unweighed',
    [offer(firstOfferId, { weighedKg: null }), offer(secondOfferId)],
    409,
    'OFFER_MEASUREMENTS_REQUIRED',
  ],
  [
    'cross-cooperative',
    [offer(firstOfferId, { cooperativeId: 3 }), offer(secondOfferId)],
    403,
    'OFFER_SCOPE_DENIED',
  ],
  [
    'already-batched',
    [offer(firstOfferId, { batchId: 9 }), offer(secondOfferId)],
    409,
    'OFFERS_ALREADY_BATCHED',
  ],
  [
    'already-reserved',
    [offer(firstOfferId, { batchReservationToken: 'other-request' }), offer(secondOfferId)],
    409,
    'OFFER_RESERVATION_CONFLICT',
  ],
])('rejects %s lots before chain submission', async (description, offers, status, code) => {
  mockPrisma.offer.findMany.mockResolvedValue(offers);

  const { res } = await runCreate();

  expect(res.status).toHaveBeenCalledWith(status);
  expect(res.json.mock.calls[0][0].code).toBe(code);
  expect(mockPrisma.offer.updateMany).not.toHaveBeenCalled();
  expect(mockBlockchain.recordBatchOnChain).not.toHaveBeenCalled();
});

test('derives authoritative weight, weighted moisture, and lot hash from Prisma offers', async () => {
  const { res, next } = await runCreate({
    body: {
      ...validBody,
      batchId: ' BAR-2026-001 ',
      village: ' Kabarnet ',
      weightKg: 999999,
      moisturePercent: 1,
    },
  });
  const expectedMoisture = ((12.345 * 18) + (7.655 * 20)) / 20;

  expect(mockBlockchain.recordBatchOnChain).toHaveBeenCalledWith({
    batchId: 'BAR-2026-001',
    village: 'Kabarnet',
    cooperativeName: cooperative.name,
    moisturePercent: expectedMoisture,
    weightGrams: 20000,
    harvestDate: '2026-11-18',
    lotIdsHash: expectedLotIdsHash,
  });
  expect(mockPrisma.honeyBatch.create).toHaveBeenCalledWith(expect.objectContaining({
    data: expect.objectContaining({
      batchId: 'BAR-2026-001',
      moistureContent: expectedMoisture,
      weightKg: 20,
      lotIdsHash: expectedLotIdsHash,
      blockchainTxHash: '0xabc',
    }),
  }));
  expect(mockPrisma.offer.updateMany.mock.calls[0][0]).toEqual({
    where: {
      id: { in: [firstOfferId, secondOfferId] },
      cooperativeId: cooperative.id,
      status: 'verified',
      batchId: null,
      batchReservationToken: null,
      weighedKg: { gt: 0 },
      moisturePercent: { gt: 0, lt: 100 },
    },
    data: { batchReservationToken: expect.any(String) },
  });
  const token = mockPrisma.offer.updateMany.mock.calls[0][0].data.batchReservationToken;
  expect(mockPrisma.offer.updateMany.mock.calls[1][0]).toEqual({
    where: {
      id: { in: [firstOfferId, secondOfferId] },
      batchReservationToken: token,
      batchId: null,
    },
    data: { batchId: 9, batchReservationToken: null },
  });
  expect(mockPrisma.$transaction).toHaveBeenCalledTimes(1);
  expect(res.status).toHaveBeenCalledWith(201);
  expect(next).not.toHaveBeenCalled();

  const chainArgs = mockBlockchain.recordBatchOnChain.mock.calls[0][0];
  const publicPayload = res.json.mock.calls[0][0];
  expect(chainArgs).not.toHaveProperty('offerIds');
  expect(JSON.stringify(chainArgs)).not.toMatch(/farmer|user|phone|mpesa|payment|reservation/i);
  expect(JSON.stringify(publicPayload)).not.toMatch(/offerIds|farmerId|batchReservationToken/i);
});

test('rounds only the chain gram representation while retaining DB kilograms', async () => {
  mockPrisma.offer.findMany.mockResolvedValue([
    offer(firstOfferId, { weighedKg: 1.2344, moisturePercent: 18 }),
    offer(secondOfferId, { weighedKg: 0.0004, moisturePercent: 19 }),
  ]);

  await runCreate();

  expect(mockBlockchain.recordBatchOnChain).toHaveBeenCalledWith(expect.objectContaining({
    weightGrams: 1235,
  }));
  expect(mockPrisma.honeyBatch.create).toHaveBeenCalledWith(expect.objectContaining({
    data: expect.objectContaining({ weightKg: 1.2348 }),
  }));
});

test('rolls back only this request reservation when compare-and-set count conflicts', async () => {
  mockPrisma.offer.updateMany
    .mockResolvedValueOnce({ count: 1 })
    .mockResolvedValueOnce({ count: 1 });

  const { res } = await runCreate();

  expect(res.status).toHaveBeenCalledWith(409);
  expect(res.json.mock.calls[0][0].code).toBe('OFFER_RESERVATION_CONFLICT');
  const token = mockPrisma.offer.updateMany.mock.calls[0][0].data.batchReservationToken;
  expect(mockPrisma.offer.updateMany.mock.calls[1][0]).toEqual({
    where: { batchReservationToken: token },
    data: { batchReservationToken: null },
  });
  expect(mockBlockchain.recordBatchOnChain).not.toHaveBeenCalled();
});

test('releases reservations when chain submission fails', async () => {
  mockPrisma.offer.updateMany
    .mockResolvedValueOnce({ count: 2 })
    .mockResolvedValueOnce({ count: 2 });
  mockBlockchain.recordBatchOnChain.mockRejectedValue(new Error('RPC failure'));

  const { res } = await runCreate();

  expect(res.status).toHaveBeenCalledWith(502);
  const token = mockPrisma.offer.updateMany.mock.calls[0][0].data.batchReservationToken;
  expect(mockPrisma.offer.updateMany.mock.calls[1][0]).toEqual({
    where: { batchReservationToken: token },
    data: { batchReservationToken: null },
  });
  expect(mockPrisma.honeyBatch.create).not.toHaveBeenCalled();
});

test('keeps reservations when database finalization fails after chain confirmation', async () => {
  mockPrisma.honeyBatch.create.mockRejectedValue(new Error('database unavailable'));

  const { res, next } = await runCreate();

  expect(res.status).toHaveBeenCalledWith(500);
  expect(res.json.mock.calls[0][0]).toEqual(expect.objectContaining({
    success: false,
    code: 'BATCH_RECONCILIATION_REQUIRED',
    data: expect.objectContaining({
      batchId: validBody.batchId,
      blockchainTxHash: '0xabc',
      lotIdsHash: expectedLotIdsHash,
    }),
  }));
  expect(mockPrisma.offer.updateMany).toHaveBeenCalledTimes(1);
  expect(next).not.toHaveBeenCalled();
});

test('keeps reservations when final compare-and-set count conflicts', async () => {
  mockPrisma.offer.updateMany
    .mockResolvedValueOnce({ count: 2 })
    .mockResolvedValueOnce({ count: 1 });

  const { res } = await runCreate();

  expect(res.status).toHaveBeenCalledWith(500);
  expect(res.json.mock.calls[0][0].code).toBe('BATCH_RECONCILIATION_REQUIRED');
  expect(mockPrisma.offer.updateMany).toHaveBeenCalledTimes(2);
});

test('ADMIN cannot create a batch without a cooperative membership', async () => {
  const { res } = await runCreate({ user: { id: 1, role: 'ADMIN', cooperativeId: null } });

  expect(res.status).toHaveBeenCalledWith(403);
  expect(res.json.mock.calls[0][0].code).toBe('NO_COOPERATIVE');
  expect(mockPrisma.cooperative.findUnique).not.toHaveBeenCalled();
});

test('staff cannot select a cooperative outside their active membership', async () => {
  const { res } = await runCreate({ body: { ...validBody, cooperativeId: '3' } });

  expect(res.status).toHaveBeenCalledWith(403);
  expect(res.json.mock.calls[0][0].code).toBe('COOPERATIVE_SCOPE_DENIED');
  expect(mockBlockchain.recordBatchOnChain).not.toHaveBeenCalled();
});

function verificationBatch(overrides = {}) {
  return {
    id: 9,
    batchId: 'BAR-2026-001',
    village: 'Kabarnet',
    harvestDate: new Date('2026-11-18T00:00:00.000Z'),
    moistureContent: 18.5,
    weightKg: 20,
    blockchainTxHash: '0xtransaction',
    blockchainBlock: 44,
    lotIdsHash: expectedLotIdsHash,
    cooperative: {
      name: 'Baringo Honey Cooperative',
      village: 'Kabarnet',
      walletAddress: '0x1111111111111111111111111111111111111111',
    },
    offers: [
      { id: firstOfferId, farmerId: 4, verifiedAt: new Date('2026-11-20T08:00:00.000Z') },
      { id: secondOfferId, farmerId: 6, verifiedAt: new Date('2026-11-20T09:00:00.000Z') },
    ],
    listings: [
      { id: 17, isAvailable: true, createdAt: new Date('2026-11-22T08:00:00.000Z') },
    ],
    ...overrides,
  };
}

function verificationChain(overrides = {}) {
  return {
    batchId: 'BAR-2026-001',
    village: 'Kabarnet',
    cooperativeName: 'Baringo Honey Cooperative',
    moisturePercent: 18.5,
    weightKg: 20,
    harvestDate: '2026-11-18',
    lotIdsHash: expectedLotIdsHash,
    verifiedBy: '0x2222222222222222222222222222222222222222',
    timestamp: '2026-11-21T06:14:00.000Z',
    ...overrides,
  };
}

test('GET /batches/:batchId/verify compares database and chain and returns privacy-safe proof details', async () => {
  mockPrisma.honeyBatch.findUnique.mockResolvedValue(verificationBatch());
  mockBlockchain.getBatchFromChain.mockResolvedValue({
    ...verificationChain(),
  });

  const response = await request(app).get('/batches/BAR-2026-001/verify');

  expect(response.status).toBe(200);
  expect(response.body).toEqual(expect.objectContaining({
    success: true,
    verified: true,
    status: 'verified',
    data: expect.objectContaining({
      batchId: 'BAR-2026-001',
      recordMatches: true,
      transactionHash: '0xtransaction',
      blockNumber: 44,
      farmerCount: 2,
      listingId: 17,
      scanCount: 1,
      chain: expect.objectContaining({
        weightKg: 20,
        moisturePercent: 18.5,
        lotIdsHash: expectedLotIdsHash,
      }),
    }),
  }));
  expect(response.body.data).not.toHaveProperty('offers');
  expect(JSON.stringify(response.body)).not.toMatch(/farmerId|phone|ipAddress/i);
  expect(mockBlockchain.getBatchFromChain).toHaveBeenCalledWith('BAR-2026-001');
  expect(mockBlockchain.isCooperative).toHaveBeenCalledWith(
    '0x1111111111111111111111111111111111111111'
  );
  expect(mockPrisma.batchScan.create).toHaveBeenCalledWith({
    data: { batchId: 'BAR-2026-001' },
  });
});

test('verification reports changed batch fields instead of claiming the record is verified', async () => {
  mockPrisma.honeyBatch.findUnique.mockResolvedValue(
    verificationBatch({ moistureContent: 22 })
  );
  mockBlockchain.getBatchFromChain.mockResolvedValue(verificationChain());

  const response = await request(app).get('/batches/BAR-2026-001/verify');

  expect(response.status).toBe(200);
  expect(response.body).toEqual(expect.objectContaining({
    verified: false,
    status: 'record_changed',
    data: expect.objectContaining({ recordMatches: false }),
  }));
});

test('verification recomputes the offer commitment from current batch relations', async () => {
  mockPrisma.honeyBatch.findUnique.mockResolvedValue(
    verificationBatch({
      offers: [
        { id: firstOfferId, farmerId: 4, verifiedAt: null },
        { id: 12, farmerId: 6, verifiedAt: null },
      ],
    })
  );
  mockBlockchain.getBatchFromChain.mockResolvedValue(verificationChain());

  const response = await request(app).get('/batches/BAR-2026-001/verify');

  expect(response.body.status).toBe('record_changed');
  expect(response.body.data).toEqual(expect.objectContaining({
    recordMatches: false,
    lotIdsHashMatches: false,
    recomputedLotIdsHash: expect.any(String),
  }));
});

test('verification reports a removed cooperative role only after the record matches', async () => {
  mockPrisma.honeyBatch.findUnique.mockResolvedValue(verificationBatch());
  mockBlockchain.getBatchFromChain.mockResolvedValue(verificationChain());
  mockBlockchain.isCooperative.mockResolvedValue(false);

  const response = await request(app).get('/batches/BAR-2026-001/verify');

  expect(response.body).toEqual(expect.objectContaining({
    verified: false,
    status: 'cooperative_removed',
  }));
});

test('missing on-chain batch returns the not-found state without adding scan activity', async () => {
  mockBlockchain.getBatchFromChain.mockResolvedValue(null);

  const response = await request(app).get('/batches/BAR-2026-099/verify');

  expect(response.status).toBe(200);
  expect(response.body).toEqual(expect.objectContaining({
    verified: false,
    status: 'not_found',
    data: { batchId: 'BAR-2026-099' },
  }));
  expect(mockPrisma.batchScan.create).not.toHaveBeenCalled();
});

test('public suspicious jar reports store the batch ID without identity or network fields', async () => {
  const response = await request(app)
    .post('/batches/BAR-2026-099/reports')
    .send({});

  expect(response.status).toBe(201);
  expect(mockPrisma.suspiciousJarReport.create).toHaveBeenCalledWith({
    data: { batchId: 'BAR-2026-099' },
  });
});
