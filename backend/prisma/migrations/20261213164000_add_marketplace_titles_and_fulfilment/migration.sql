CREATE TYPE "FulfilmentType" AS ENUM ('PICKUP', 'DELIVERY');

ALTER TABLE "Order"
  ADD COLUMN "fulfilment" "FulfilmentType" NOT NULL DEFAULT 'PICKUP';

ALTER TABLE "Listing"
  ADD COLUMN "title" TEXT;
