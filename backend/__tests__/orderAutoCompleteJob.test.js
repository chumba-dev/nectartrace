const mockPrisma = {
  $transaction: jest.fn(),
  order: { findMany: jest.fn() },
};
const mockLogger = { info: jest.fn(), warn: jest.fn(), error: jest.fn() };
const mockCron = { schedule: jest.fn() };
const mockEnv = { orders: { autoCompleteEnabled: false } };

jest.mock('../src/config/db', () => mockPrisma);
jest.mock('../src/config/env', () => mockEnv);
jest.mock('../src/utils/logger', () => mockLogger);
jest.mock('node-cron', () => mockCron);

const {
  runOrderAutoComplete,
  startOrderAutoCompleteJob,
  stopOrderAutoCompleteJob,
} = require('../src/jobs/orderAutoComplete');

beforeEach(() => {
  jest.resetAllMocks();
  mockEnv.orders.autoCompleteEnabled = false;
});

test('auto-completes only delivered orders at least seven days old and logs each completion', async () => {
  const now = new Date('2026-12-13T12:00:00.000Z');
  const cutoff = new Date('2026-12-06T12:00:00.000Z');
  const tx = {
    $queryRaw: jest.fn().mockResolvedValue([]),
    order: {
      findUnique: jest.fn()
        .mockResolvedValueOnce({
          id: 11,
          status: 'DELIVERED',
          deliveredAt: new Date('2026-12-05T12:00:00.000Z'),
        })
        .mockResolvedValueOnce({
          id: 12,
          status: 'COMPLETED',
          deliveredAt: new Date('2026-12-05T12:00:00.000Z'),
        }),
      update: jest.fn(),
    },
  };
  mockPrisma.order.findMany.mockResolvedValue([{ id: 11 }, { id: 12 }]);
  mockPrisma.$transaction.mockImplementation(async (operation) => operation(tx));

  const result = await runOrderAutoComplete(now);

  expect(mockPrisma.order.findMany).toHaveBeenCalledWith({
    where: { status: 'DELIVERED', deliveredAt: { lte: cutoff } },
    select: { id: true },
    orderBy: { id: 'asc' },
    take: 100,
  });
  expect(tx.order.update).toHaveBeenCalledTimes(1);
  expect(tx.order.update).toHaveBeenCalledWith({
    where: { id: 11 },
    data: { status: 'COMPLETED', completedAt: now },
  });
  expect(result).toEqual({ skipped: false, completedCount: 1 });
  expect(mockLogger.info).toHaveBeenCalledWith(
    'Order auto-completed after seven days delivered',
    { orderId: 11 }
  );
});

test('auto-completion scheduler is disabled unless explicitly enabled', () => {
  expect(startOrderAutoCompleteJob()).toBeNull();
  expect(mockCron.schedule).not.toHaveBeenCalled();
});

test('auto-completion scheduler starts when explicitly enabled', () => {
  const task = { stop: jest.fn() };
  mockEnv.orders.autoCompleteEnabled = true;
  mockCron.schedule.mockReturnValue(task);

  const scheduledTask = startOrderAutoCompleteJob();

  expect(scheduledTask).toBe(task);
  expect(mockCron.schedule).toHaveBeenCalledWith(
    '0 * * * *',
    expect.any(Function)
  );
  stopOrderAutoCompleteJob();
  expect(task.stop).toHaveBeenCalledTimes(1);
});
