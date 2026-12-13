ALTER TABLE "Order"
  ADD COLUMN "confirmedAt" TIMESTAMP(3),
  ADD COLUMN "deliveredAt" TIMESTAMP(3),
  ADD COLUMN "cancelReason" TEXT;
