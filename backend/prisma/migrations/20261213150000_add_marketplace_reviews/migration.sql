CREATE TYPE "ReviewStatus" AS ENUM ('PUBLISHED', 'FLAGGED', 'HIDDEN');
CREATE TYPE "ReportReason" AS ENUM ('FAKE', 'SPAM', 'ABUSIVE', 'OFF_TOPIC', 'OTHER');
CREATE TYPE "IssueType" AS ENUM ('NOT_AS_DESCRIBED', 'NOT_DELIVERED', 'DAMAGED', 'BATCH_MISMATCH', 'OTHER');
CREATE TYPE "IssueStatus" AS ENUM ('OPEN', 'INVESTIGATING', 'RESOLVED', 'DISMISSED');

ALTER TABLE "Cooperative"
  ADD COLUMN "ratingCount" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "ratingSum" INTEGER NOT NULL DEFAULT 0;

ALTER TABLE "Listing"
  ADD COLUMN "ratingCount" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "ratingSum" INTEGER NOT NULL DEFAULT 0;

CREATE TABLE "Review" (
  "id" SERIAL NOT NULL,
  "orderId" INTEGER NOT NULL,
  "listingId" INTEGER NOT NULL,
  "batchId" INTEGER NOT NULL,
  "cooperativeId" INTEGER NOT NULL,
  "buyerId" INTEGER NOT NULL,
  "rating" INTEGER NOT NULL,
  "qualityRating" INTEGER,
  "accuracyRating" INTEGER,
  "deliveryRating" INTEGER,
  "comment" TEXT,
  "photoUrl" TEXT,
  "status" "ReviewStatus" NOT NULL DEFAULT 'PUBLISHED',
  "editedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "Review_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "review_rating_range" CHECK ("rating" BETWEEN 1 AND 5),
  CONSTRAINT "review_quality_rating_range" CHECK ("qualityRating" IS NULL OR "qualityRating" BETWEEN 1 AND 5),
  CONSTRAINT "review_accuracy_rating_range" CHECK ("accuracyRating" IS NULL OR "accuracyRating" BETWEEN 1 AND 5),
  CONSTRAINT "review_delivery_rating_range" CHECK ("deliveryRating" IS NULL OR "deliveryRating" BETWEEN 1 AND 5)
);

CREATE TABLE "ReviewReply" (
  "id" SERIAL NOT NULL,
  "reviewId" INTEGER NOT NULL,
  "cooperativeId" INTEGER NOT NULL,
  "body" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "ReviewReply_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ReviewReport" (
  "id" SERIAL NOT NULL,
  "reviewId" INTEGER NOT NULL,
  "reporterId" INTEGER NOT NULL,
  "reason" "ReportReason" NOT NULL,
  "note" TEXT,
  "resolved" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "ReviewReport_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "OrderIssue" (
  "id" SERIAL NOT NULL,
  "orderId" INTEGER NOT NULL,
  "reporterId" INTEGER NOT NULL,
  "type" "IssueType" NOT NULL,
  "description" TEXT NOT NULL,
  "status" "IssueStatus" NOT NULL DEFAULT 'OPEN',
  "resolution" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "resolvedAt" TIMESTAMP(3),

  CONSTRAINT "OrderIssue_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "Review_orderId_key" ON "Review"("orderId");
CREATE INDEX "Review_listingId_status_createdAt_idx" ON "Review"("listingId", "status", "createdAt");
CREATE INDEX "Review_cooperativeId_status_idx" ON "Review"("cooperativeId", "status");

CREATE UNIQUE INDEX "ReviewReply_reviewId_key" ON "ReviewReply"("reviewId");

CREATE UNIQUE INDEX "ReviewReport_reviewId_reporterId_key" ON "ReviewReport"("reviewId", "reporterId");
CREATE INDEX "ReviewReport_resolved_idx" ON "ReviewReport"("resolved");

CREATE INDEX "OrderIssue_status_type_idx" ON "OrderIssue"("status", "type");

ALTER TABLE "Review"
  ADD CONSTRAINT "Review_orderId_fkey"
  FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "Review_listingId_fkey"
  FOREIGN KEY ("listingId") REFERENCES "Listing"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "Review_batchId_fkey"
  FOREIGN KEY ("batchId") REFERENCES "HoneyBatch"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "Review_cooperativeId_fkey"
  FOREIGN KEY ("cooperativeId") REFERENCES "Cooperative"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "Review_buyerId_fkey"
  FOREIGN KEY ("buyerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ReviewReply"
  ADD CONSTRAINT "ReviewReply_reviewId_fkey"
  FOREIGN KEY ("reviewId") REFERENCES "Review"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "ReviewReply_cooperativeId_fkey"
  FOREIGN KEY ("cooperativeId") REFERENCES "Cooperative"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ReviewReport"
  ADD CONSTRAINT "ReviewReport_reviewId_fkey"
  FOREIGN KEY ("reviewId") REFERENCES "Review"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "ReviewReport_reporterId_fkey"
  FOREIGN KEY ("reporterId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "OrderIssue"
  ADD CONSTRAINT "OrderIssue_orderId_fkey"
  FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "OrderIssue_reporterId_fkey"
  FOREIGN KEY ("reporterId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
