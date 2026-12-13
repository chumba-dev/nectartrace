const mockPrisma = {
  $transaction: jest.fn(),
  order: { findMany: jest.fn() },
};
const mockNotifyCooperativeLeaders = jest.fn();
const mockSendNotification = jest.fn();
const mockLogger = { info: jest.fn(), warn: jest.fn(), error: jest.fn() };

jest.mock('../src/config/db', () => mockPrisma);
jest.mock('../src/services/notificationService', () => ({
  notifyCooperativeLeaders: mockNotifyCooperativeLeaders,
}));
jest.mock('../src/services/smsService', () => ({
  sendNotification: mockSendNotification,
}));
jest.mock('../src/utils/logger', () => mockLogger);

const {
  cancelOrder,
  createOrder,
  confirmOrderReceipt,
  listAdminOrders,
  listOrders,
  updateOrderStatus,
} = require('../src/controllers/orderController');

function createResponse() {
  const res = {};
  res.status = jest.fn(() => res);
  res.json = jest.fn(() => res);
  return res;
}

beforeEach(() => {
  jest.resetAllMocks();
  mockPrisma.order.findMany.mockResolvedValue([]);
});

test.each([0, -1, '0', '-2.5'])(
  'order creation rejects nonpositive quantity %p before a transaction',
  async (quantityKg) => {
    const req = {
      body: { listingId: 4, quantityKg },
      user: { id: 8, role: 'BUYER' },
    };
    const res = createResponse();
    const next = jest.fn();

    await createOrder(req, res, next);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({
      success: false,
      message: 'quantityKg must be a positive finite number',
    });
    expect(mockPrisma.$transaction).not.toHaveBeenCalled();
    expect(next).not.toHaveBeenCalled();
  }
);

test('order creation rejects unsupported fulfilment options before a transaction', async () => {
  const res = createResponse();

  await createOrder(
    {
      body: { listingId: 4, quantityKg: 2, fulfilment: 'COURIER' },
      user: { id: 8, role: 'BUYER' },
    },
    res,
    jest.fn()
  );

  expect(res.status).toHaveBeenCalledWith(400);
  expect(res.json).toHaveBeenCalledWith({
    success: false,
    message: 'fulfilment must be PICKUP or DELIVERY',
  });
  expect(mockPrisma.$transaction).not.toHaveBeenCalled();
});

test('order creation reserves inventory atomically before creating the order', async () => {
  const order = { id: 31, listingId: 4, buyerId: 8, quantityKg: 2, totalPrice: 1200 };
  const tx = {
    listing: {
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      findUnique: jest.fn().mockResolvedValue({
        id: 4,
        cooperativeId: 12,
        quantityKg: 0,
        pricePerKg: 600,
        isAvailable: true,
      }),
      update: jest.fn().mockResolvedValue({
        id: 4,
        cooperativeId: 12,
        quantityKg: 0,
        pricePerKg: 600,
        isAvailable: false,
      }),
    },
    order: {
      create: jest.fn().mockResolvedValue(order),
    },
  };
  mockPrisma.$transaction.mockImplementation(async (operation) => operation(tx));
  const req = {
    body: {
      listingId: '4',
      quantityKg: '2',
      fulfilment: 'DELIVERY',
      notes: 'Deliver Friday',
    },
    user: { id: 8, role: 'BUYER' },
  };
  const res = createResponse();
  const next = jest.fn();

  await createOrder(req, res, next);

  expect(mockPrisma.$transaction).toHaveBeenCalledTimes(1);
  expect(tx.listing.updateMany).toHaveBeenCalledWith({
    where: { id: 4, isAvailable: true, quantityKg: { gte: 2 } },
    data: { quantityKg: { decrement: 2 } },
  });
  expect(tx.listing.update).toHaveBeenCalledWith({
    where: { id: 4 },
    data: { isAvailable: false },
  });
  expect(tx.order.create).toHaveBeenCalledWith({
    data: {
      listingId: 4,
      buyerId: 8,
      quantityKg: 2,
      totalPrice: 1200,
      fulfilment: 'DELIVERY',
      notes: 'Deliver Friday',
    },
    include: { listing: true },
  });
  expect(mockNotifyCooperativeLeaders).toHaveBeenCalledWith(expect.objectContaining({
    client: tx,
    cooperativeId: 12,
    type: 'ORDER_CREATED',
    entityType: 'Order',
    entityId: 31,
  }));
  expect(res.status).toHaveBeenCalledWith(201);
  expect(res.json).toHaveBeenCalledWith({ success: true, data: order });
  expect(next).not.toHaveBeenCalled();
});

test('cancelling an order restores inventory in the status transaction', async () => {
  const existingOrder = {
    id: 31,
    status: 'PENDING',
    quantityKg: 2,
    listing: { id: 4, cooperativeId: 12 },
  };
  const cancelledOrder = { ...existingOrder, status: 'CANCELLED' };
  const tx = {
    $queryRaw: jest.fn().mockResolvedValue([]),
    order: {
      findUnique: jest.fn().mockResolvedValue(existingOrder),
      update: jest.fn().mockResolvedValue(cancelledOrder),
    },
    listing: {
      update: jest.fn().mockResolvedValue({ id: 4, quantityKg: 2, isAvailable: true }),
    },
  };
  mockPrisma.$transaction.mockImplementation(async (operation) => operation(tx));
  const req = {
    params: { id: '31' },
    body: { status: 'CANCELLED', reason: 'Unable to fulfil the order' },
    user: { id: 5, role: 'COOPERATIVE_STAFF', cooperativeId: 12 },
    cooperativeMembership: { cooperativeId: 12, role: 'STAFF', isActive: true },
  };
  const res = createResponse();
  const next = jest.fn();

  await updateOrderStatus(req, res, next);

  expect(mockPrisma.$transaction).toHaveBeenCalledTimes(1);
  expect(tx.$queryRaw).toHaveBeenCalledTimes(2);
  expect(tx.listing.update).toHaveBeenCalledWith({
    where: { id: 4 },
    data: {
      quantityKg: { increment: 2 },
      isAvailable: true,
    },
  });
  expect(tx.order.update).toHaveBeenCalledWith({
    where: { id: 31 },
    data: {
      status: 'CANCELLED',
      cancelReason: 'Unable to fulfil the order',
    },
  });
  expect(res.json).toHaveBeenCalledWith({ success: true, data: cancelledOrder });
  expect(next).not.toHaveBeenCalled();
});

test.each([
  ['PENDING', 'CONFIRMED', 'confirmedAt'],
  ['CONFIRMED', 'DELIVERED', 'deliveredAt'],
])('%s can transition to %s and records its timestamp', async (from, to, timestampField) => {
  const existingOrder = {
    id: 31,
    status: from,
    quantityKg: 2,
    listing: { id: 4, cooperativeId: 12 },
    buyer: { phone: '254700000000' },
  };
  const tx = {
    $queryRaw: jest.fn().mockResolvedValue([]),
    order: {
      findUnique: jest.fn().mockResolvedValue(existingOrder),
      update: jest.fn().mockResolvedValue({ ...existingOrder, status: to }),
    },
    listing: { update: jest.fn() },
  };
  mockPrisma.$transaction.mockImplementation(async (operation) => operation(tx));
  const res = createResponse();

  await updateOrderStatus(
    {
      params: { id: '31' },
      body: { status: to },
      user: { id: 5, role: 'COOPERATIVE_STAFF' },
      cooperativeMembership: { cooperativeId: 12, role: 'STAFF', isActive: true },
    },
    res,
    jest.fn()
  );

  expect(tx.order.update).toHaveBeenCalledWith({
    where: { id: 31 },
    data: expect.objectContaining({
      status: to,
      [timestampField]: expect.any(Date),
    }),
  });
  expect(res.json).toHaveBeenCalledWith({
    success: true,
    data: expect.objectContaining({ status: to }),
  });
});

test('cooperative staff can cancel a confirmed order and records the reason', async () => {
  const confirmedOrder = {
    id: 31,
    status: 'CONFIRMED',
    quantityKg: 2,
    listing: { id: 4, cooperativeId: 12 },
  };
  const tx = {
    $queryRaw: jest.fn().mockResolvedValue([]),
    order: {
      findUnique: jest.fn().mockResolvedValue(confirmedOrder),
      update: jest.fn().mockResolvedValue({
        ...confirmedOrder,
        status: 'CANCELLED',
        cancelReason: 'Delivery unavailable',
      }),
    },
    listing: { update: jest.fn() },
  };
  mockPrisma.$transaction.mockImplementation(async (operation) => operation(tx));
  const res = createResponse();

  await updateOrderStatus(
    {
      params: { id: '31' },
      body: { status: 'CANCELLED', reason: 'Delivery unavailable' },
      user: { id: 5, role: 'COOPERATIVE_STAFF' },
      cooperativeMembership: { cooperativeId: 12, role: 'STAFF', isActive: true },
    },
    res,
    jest.fn()
  );

  expect(tx.listing.update).toHaveBeenCalledWith({
    where: { id: 4 },
    data: { quantityKg: { increment: 2 }, isAvailable: true },
  });
  expect(tx.order.update).toHaveBeenCalledWith({
    where: { id: 31 },
    data: { status: 'CANCELLED', cancelReason: 'Delivery unavailable' },
  });
});

test.each([
  ['PENDING', 'DELIVERED'],
  ['PENDING', 'COMPLETED'],
  ['CONFIRMED', 'COMPLETED'],
  ['DELIVERED', 'CANCELLED'],
  ['CANCELLED', 'COMPLETED'],
  ['COMPLETED', 'CANCELLED'],
])('rejects illegal cooperative transition %s to %s', async (from, to) => {
  const tx = {
    $queryRaw: jest.fn().mockResolvedValue([]),
    order: {
      findUnique: jest.fn().mockResolvedValue({
        id: 31,
        status: from,
        listing: { id: 4, cooperativeId: 12 },
      }),
      update: jest.fn(),
    },
    listing: { update: jest.fn() },
  };
  mockPrisma.$transaction.mockImplementation(async (operation) => operation(tx));
  const res = createResponse();

  await updateOrderStatus(
    {
      params: { id: '31' },
      body: {
        status: to,
        ...(to === 'CANCELLED' && { reason: 'Cannot fulfil' }),
      },
      user: { id: 5, role: 'COOPERATIVE_STAFF' },
      cooperativeMembership: { cooperativeId: 12, role: 'STAFF', isActive: true },
    },
    res,
    jest.fn()
  );

  expect(res.status).toHaveBeenCalledWith(400);
  expect(tx.order.update).not.toHaveBeenCalled();
});

test('cooperative cancellation requires a non-empty reason', async () => {
  const res = createResponse();

  await updateOrderStatus(
    {
      params: { id: '31' },
      body: { status: 'CANCELLED', reason: '   ' },
      user: { id: 5, role: 'COOPERATIVE_STAFF' },
      cooperativeMembership: { cooperativeId: 12, role: 'STAFF', isActive: true },
    },
    res,
    jest.fn()
  );

  expect(res.status).toHaveBeenCalledWith(400);
  expect(res.json).toHaveBeenCalledWith({
    success: false,
    message: 'A cancellation reason is required',
  });
  expect(mockPrisma.$transaction).not.toHaveBeenCalled();
});

test('buyers can cancel their own pending order and restore its reserved quantity', async () => {
  const pendingOrder = {
    id: 31,
    buyerId: 8,
    status: 'PENDING',
    quantityKg: 2,
    listing: { id: 4 },
  };
  const tx = {
    $queryRaw: jest.fn().mockResolvedValue([]),
    order: {
      findFirst: jest.fn().mockResolvedValue(pendingOrder),
      update: jest.fn().mockResolvedValue({
        ...pendingOrder,
        status: 'CANCELLED',
        cancelReason: 'Changed my mind',
      }),
    },
    listing: { update: jest.fn() },
  };
  mockPrisma.$transaction.mockImplementation(async (operation) => operation(tx));
  const res = createResponse();

  await cancelOrder(
    {
      params: { id: '31' },
      body: { reason: 'Changed my mind' },
      user: { id: 8, role: 'BUYER' },
    },
    res,
    jest.fn()
  );

  expect(tx.order.findFirst).toHaveBeenCalledWith({
    where: { id: 31, buyerId: 8 },
    include: { listing: { select: { id: true } } },
  });
  expect(tx.listing.update).toHaveBeenCalledWith({
    where: { id: 4 },
    data: { quantityKg: { increment: 2 }, isAvailable: true },
  });
  expect(tx.order.update).toHaveBeenCalledWith({
    where: { id: 31 },
    data: { status: 'CANCELLED', cancelReason: 'Changed my mind' },
  });
  expect(res.json).toHaveBeenCalledWith({
    success: true,
    data: expect.objectContaining({ status: 'CANCELLED' }),
  });
});

test('buyers cannot cancel an order owned by someone else or after confirmation', async () => {
  const tx = {
    $queryRaw: jest.fn().mockResolvedValue([]),
    order: { findFirst: jest.fn(), update: jest.fn() },
    listing: { update: jest.fn() },
  };
  mockPrisma.$transaction.mockImplementation(async (operation) => operation(tx));
  const notFoundResponse = createResponse();
  tx.order.findFirst.mockResolvedValueOnce(null);
  await cancelOrder(
    { params: { id: '31' }, body: {}, user: { id: 8, role: 'BUYER' } },
    notFoundResponse,
    jest.fn()
  );
  expect(notFoundResponse.status).toHaveBeenCalledWith(404);

  const confirmedResponse = createResponse();
  tx.order.findFirst.mockResolvedValueOnce({
    id: 31,
    buyerId: 8,
    status: 'CONFIRMED',
    listing: { id: 4 },
  });
  await cancelOrder(
    { params: { id: '31' }, body: {}, user: { id: 8, role: 'BUYER' } },
    confirmedResponse,
    jest.fn()
  );
  expect(confirmedResponse.status).toHaveBeenCalledWith(409);
  expect(tx.order.update).not.toHaveBeenCalled();
  expect(tx.listing.update).not.toHaveBeenCalled();
});

test('delivery SMS failure is logged without delaying the delivered response', async () => {
  const deliveredOrder = {
    id: 31,
    status: 'CONFIRMED',
    quantityKg: 2,
    listing: { id: 4, cooperativeId: 12 },
    buyer: { phone: '254700000000' },
  };
  const tx = {
    $queryRaw: jest.fn().mockResolvedValue([]),
    order: {
      findUnique: jest.fn().mockResolvedValue(deliveredOrder),
      update: jest.fn().mockResolvedValue({ ...deliveredOrder, status: 'DELIVERED' }),
    },
    listing: { update: jest.fn() },
  };
  let rejectSms;
  mockSendNotification.mockReturnValue(
    new Promise((_resolve, reject) => {
      rejectSms = reject;
    })
  );
  mockPrisma.$transaction.mockImplementation(async (operation) => operation(tx));
  const res = createResponse();

  await updateOrderStatus(
    {
      params: { id: '31' },
      body: { status: 'DELIVERED' },
      user: { id: 5, role: 'COOPERATIVE_STAFF' },
      cooperativeMembership: { cooperativeId: 12, role: 'STAFF', isActive: true },
    },
    res,
    jest.fn()
  );
  await Promise.resolve();

  expect(res.json).toHaveBeenCalledWith({
    success: true,
    data: expect.objectContaining({ status: 'DELIVERED' }),
  });
  expect(mockSendNotification).toHaveBeenCalledWith(
    '254700000000',
    expect.stringMatching(/confirm receipt/i)
  );

  rejectSms(new Error('SMS provider unavailable'));
  await new Promise((resolve) => setImmediate(resolve));
  expect(mockLogger.warn).toHaveBeenCalledWith(
    'Delivered order SMS failed',
    expect.objectContaining({
      orderId: 31,
      error: 'SMS provider unavailable',
    })
  );
});

test('an administrator cannot update order status', async () => {
  const req = {
    params: { id: '31' },
    body: { status: 'CONFIRMED' },
    user: { id: 1, role: 'ADMIN' },
  };
  const res = createResponse();

  await updateOrderStatus(req, res, jest.fn());

  expect(res.status).toHaveBeenCalledWith(403);
  expect(mockPrisma.$transaction).not.toHaveBeenCalled();
});

test('cooperative staff cannot mark an order completed', async () => {
  const deliveredOrder = {
    id: 31,
    status: 'DELIVERED',
    quantityKg: 2,
    listing: { id: 4, cooperativeId: 12 },
  };
  const tx = {
    $queryRaw: jest.fn().mockResolvedValue([]),
    order: {
      findUnique: jest.fn().mockResolvedValue(deliveredOrder),
      update: jest.fn(),
    },
  };
  mockPrisma.$transaction.mockImplementation(async (operation) => operation(tx));
  const res = createResponse();

  await updateOrderStatus(
    {
      params: { id: '31' },
      body: { status: 'COMPLETED' },
      user: { id: 5, role: 'COOPERATIVE_STAFF' },
      cooperativeMembership: {
        cooperativeId: 12,
        role: 'STAFF',
        isActive: true,
      },
    },
    res,
    jest.fn()
  );

  expect(res.status).toHaveBeenCalledWith(400);
  expect(tx.order.update).not.toHaveBeenCalled();
});

test('a buyer can confirm receipt only after delivery', async () => {
  const deliveredOrder = {
    id: 31,
    buyerId: 8,
    status: 'DELIVERED',
    completedAt: null,
  };
  const tx = {
    $queryRaw: jest.fn().mockResolvedValue([]),
    order: {
      findFirst: jest.fn().mockResolvedValue(deliveredOrder),
      update: jest.fn().mockImplementation(({ data }) =>
        Promise.resolve({ ...deliveredOrder, ...data })
      ),
    },
  };
  mockPrisma.$transaction.mockImplementation(async (operation) => operation(tx));
  const req = {
    params: { id: '31' },
    user: { id: 8, role: 'BUYER' },
  };
  const res = createResponse();
  const next = jest.fn();

  await confirmOrderReceipt(req, res, next);

  expect(tx.$queryRaw).toHaveBeenCalledTimes(1);
  expect(tx.order.findFirst).toHaveBeenCalledWith({
    where: { id: 31, buyerId: 8 },
  });
  expect(tx.order.update).toHaveBeenCalledWith({
    where: { id: 31 },
    data: { status: 'COMPLETED', completedAt: expect.any(Date) },
  });
  expect(res.json).toHaveBeenCalledWith({
    success: true,
    data: expect.objectContaining({ status: 'COMPLETED' }),
  });
  expect(next).not.toHaveBeenCalled();
});

test('receipt confirmation rejects orders that are not delivered', async () => {
  const tx = {
    $queryRaw: jest.fn().mockResolvedValue([]),
    order: {
      findFirst: jest.fn().mockResolvedValue({
        id: 31,
        buyerId: 8,
        status: 'CONFIRMED',
      }),
      update: jest.fn(),
    },
  };
  mockPrisma.$transaction.mockImplementation(async (operation) => operation(tx));
  const res = createResponse();

  await confirmOrderReceipt(
    { params: { id: '31' }, user: { id: 8, role: 'BUYER' } },
    res,
    jest.fn()
  );

  expect(res.status).toHaveBeenCalledWith(409);
  expect(tx.order.update).not.toHaveBeenCalled();
});

test('a cancelled order cannot be completed', async () => {
  const tx = {
    $queryRaw: jest.fn().mockResolvedValue([]),
    order: {
      findFirst: jest.fn().mockResolvedValue({
        id: 31,
        buyerId: 8,
        status: 'CANCELLED',
      }),
      update: jest.fn(),
    },
  };
  mockPrisma.$transaction.mockImplementation(async (operation) => operation(tx));
  const res = createResponse();

  await confirmOrderReceipt(
    { params: { id: '31' }, user: { id: 8, role: 'BUYER' } },
    res,
    jest.fn()
  );

  expect(res.status).toHaveBeenCalledWith(409);
  expect(tx.order.update).not.toHaveBeenCalled();
});

test('receipt confirmation does not reveal orders owned by another buyer', async () => {
  const tx = {
    $queryRaw: jest.fn().mockResolvedValue([]),
    order: {
      findFirst: jest.fn().mockResolvedValue(null),
      update: jest.fn(),
    },
  };
  mockPrisma.$transaction.mockImplementation(async (operation) => operation(tx));
  const res = createResponse();

  await confirmOrderReceipt(
    { params: { id: '31' }, user: { id: 8, role: 'BUYER' } },
    res,
    jest.fn()
  );

  expect(res.status).toHaveBeenCalledWith(404);
  expect(tx.order.update).not.toHaveBeenCalled();
});

test('receipt confirmation is idempotent for completed orders', async () => {
  const completedOrder = {
    id: 31,
    buyerId: 8,
    status: 'COMPLETED',
    completedAt: new Date('2026-12-01T10:00:00.000Z'),
  };
  const tx = {
    $queryRaw: jest.fn().mockResolvedValue([]),
    order: {
      findFirst: jest.fn().mockResolvedValue(completedOrder),
      update: jest.fn(),
    },
  };
  mockPrisma.$transaction.mockImplementation(async (operation) => operation(tx));
  const res = createResponse();

  await confirmOrderReceipt(
    { params: { id: '31' }, user: { id: 8, role: 'BUYER' } },
    res,
    jest.fn()
  );

  expect(tx.order.update).not.toHaveBeenCalled();
  expect(res.json).toHaveBeenCalledWith({
    success: true,
    data: completedOrder,
  });
});

test('cooperative members read only their cooperative orders while ADMIN reads all', async () => {
  const memberRes = createResponse();
  await listOrders({
    user: { id: 5, role: 'COOPERATIVE_STAFF' },
    cooperativeMembership: { cooperativeId: 12, role: 'STAFF', isActive: true },
  }, memberRes, jest.fn());
  expect(mockPrisma.order.findMany.mock.calls[0][0].where).toEqual({
    listing: { cooperativeId: 12 },
  });

  const adminRes = createResponse();
  await listOrders({ user: { id: 1, role: 'ADMIN' } }, adminRes, jest.fn());
  expect(mockPrisma.order.findMany.mock.calls[1][0].where).toEqual({});
});

test('admin order listing supports cooperative and status filters read-only', async () => {
  const res = createResponse();

  await listAdminOrders({
    query: { cooperativeId: '12', status: 'PENDING' },
    user: { id: 1, role: 'ADMIN' },
  }, res, jest.fn());

  expect(mockPrisma.order.findMany).toHaveBeenCalledWith(expect.objectContaining({
    where: {
      listing: { cooperativeId: 12 },
      status: 'PENDING',
    },
  }));
  expect(res.json).toHaveBeenCalledWith({ success: true, data: [] });
});
