const cron = require('node-cron');
const prisma = require('../config/db');
const env = require('../config/env');
const logger = require('../utils/logger');

const AUTO_COMPLETE_AFTER_MS = 7 * 24 * 60 * 60 * 1000;
const AUTO_COMPLETE_SCHEDULE = '0 * * * *';
let task = null;
let runInProgress = false;

async function runOrderAutoComplete(now = new Date()) {
  if (runInProgress) return { skipped: true, completedCount: 0 };

  runInProgress = true;
  try {
    const cutoff = new Date(now.getTime() - AUTO_COMPLETE_AFTER_MS);
    const dueOrders = await prisma.order.findMany({
      where: {
        status: 'DELIVERED',
        deliveredAt: { lte: cutoff },
      },
      select: { id: true },
      orderBy: { id: 'asc' },
      take: 100,
    });
    let completedCount = 0;

    for (const { id } of dueOrders) {
      const completed = await prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT "id" FROM "Order" WHERE "id" = ${id} FOR UPDATE`;
        const order = await tx.order.findUnique({
          where: { id },
          select: { id: true, status: true, deliveredAt: true },
        });
        if (
          !order
          || order.status !== 'DELIVERED'
          || !order.deliveredAt
          || order.deliveredAt > cutoff
        ) {
          return false;
        }

        await tx.order.update({
          where: { id },
          data: { status: 'COMPLETED', completedAt: now },
        });
        return true;
      });

      if (completed) {
        completedCount += 1;
        logger.info('Order auto-completed after seven days delivered', { orderId: id });
      }
    }

    return { skipped: false, completedCount };
  } finally {
    runInProgress = false;
  }
}

function startOrderAutoCompleteJob() {
  if (!env.orders.autoCompleteEnabled || task) return task;

  task = cron.schedule(AUTO_COMPLETE_SCHEDULE, () => {
    runOrderAutoComplete().catch((error) => {
      logger.error('Order auto-completion job failed', { error: error.message });
    });
  });
  return task;
}

function stopOrderAutoCompleteJob() {
  if (!task) return;
  task.stop();
  task = null;
}

module.exports = {
  runOrderAutoComplete,
  startOrderAutoCompleteJob,
  stopOrderAutoCompleteJob,
};
