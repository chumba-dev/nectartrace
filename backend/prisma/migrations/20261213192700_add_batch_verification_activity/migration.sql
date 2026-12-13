ALTER TABLE "HoneyBatch"
  ADD COLUMN "blockchainBlock" INTEGER;

CREATE TABLE "BatchScan" (
  "id" SERIAL NOT NULL,
  "batchId" TEXT NOT NULL,
  "scannedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "BatchScan_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "BatchScan_batchId_fkey" FOREIGN KEY ("batchId")
    REFERENCES "HoneyBatch"("batchId") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "BatchScan_batchId_scannedAt_idx"
  ON "BatchScan"("batchId", "scannedAt");

CREATE TABLE "SuspiciousJarReport" (
  "id" SERIAL NOT NULL,
  "batchId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "SuspiciousJarReport_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "SuspiciousJarReport_batchId_createdAt_idx"
  ON "SuspiciousJarReport"("batchId", "createdAt");
