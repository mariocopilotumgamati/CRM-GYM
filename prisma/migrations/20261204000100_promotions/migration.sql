CREATE TYPE "PromotionKind" AS ENUM ('PERCENT', 'AMOUNT', 'COMBO');

CREATE TABLE "Promotion" (
  "id" TEXT NOT NULL,
  "gymId" TEXT NOT NULL,
  "name" VARCHAR(120) NOT NULL,
  "kind" "PromotionKind" NOT NULL,
  "value" DECIMAL(12,2) NOT NULL,
  "startsAt" TIMESTAMPTZ(3) NOT NULL,
  "endsAt" TIMESTAMPTZ(3) NOT NULL,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "version" INTEGER NOT NULL DEFAULT 1,
  "requestKey" UUID NOT NULL,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "Promotion_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Promotion_value_check" CHECK ("value" >= 0 AND ("kind" <> 'PERCENT' OR "value" <= 100)),
  CONSTRAINT "Promotion_dates_check" CHECK ("startsAt" < "endsAt"),
  CONSTRAINT "Promotion_version_check" CHECK ("version" > 0)
);

CREATE TABLE "PromotionItem" (
  "id" TEXT NOT NULL,
  "gymId" TEXT NOT NULL,
  "promotionId" TEXT NOT NULL,
  "productId" TEXT,
  "planId" TEXT,
  "quantity" INTEGER NOT NULL,
  CONSTRAINT "PromotionItem_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "PromotionItem_target_check" CHECK (
    ("productId" IS NOT NULL AND "planId" IS NULL) OR
    ("productId" IS NULL AND "planId" IS NOT NULL)
  ),
  CONSTRAINT "PromotionItem_quantity_check" CHECK ("quantity" > 0)
);

ALTER TABLE "Membership" ADD COLUMN "basePrice" DECIMAL(12,2);
UPDATE "Membership" SET "basePrice" = "appliedPrice";
ALTER TABLE "Membership" ADD COLUMN "promotionId" TEXT;
ALTER TABLE "Sale" ADD COLUMN "discountAmount" DECIMAL(12,2) NOT NULL DEFAULT 0;
ALTER TABLE "Sale" ADD COLUMN "promotionId" TEXT;
ALTER TABLE "SaleItem" ADD COLUMN "basePrice" DECIMAL(12,2) NOT NULL DEFAULT 0;
UPDATE "SaleItem" SET "basePrice" = "price";
DROP INDEX "SaleItem_saleId_productId_key";

CREATE UNIQUE INDEX "Promotion_id_gymId_key" ON "Promotion"("id", "gymId");
CREATE UNIQUE INDEX "Promotion_gymId_name_key" ON "Promotion"("gymId", "name");
CREATE UNIQUE INDEX "Promotion_requestKey_key" ON "Promotion"("requestKey");
CREATE INDEX "Promotion_gymId_isActive_startsAt_endsAt_idx" ON "Promotion"("gymId", "isActive", "startsAt", "endsAt");
CREATE UNIQUE INDEX "PromotionItem_promotionId_productId_key" ON "PromotionItem"("promotionId", "productId");
CREATE UNIQUE INDEX "PromotionItem_promotionId_planId_key" ON "PromotionItem"("promotionId", "planId");
CREATE INDEX "PromotionItem_gymId_promotionId_idx" ON "PromotionItem"("gymId", "promotionId");
CREATE INDEX "Membership_gymId_promotionId_idx" ON "Membership"("gymId", "promotionId");
CREATE INDEX "Sale_gymId_promotionId_idx" ON "Sale"("gymId", "promotionId");
CREATE INDEX "SaleItem_saleId_productId_idx" ON "SaleItem"("saleId", "productId");

ALTER TABLE "Promotion" ADD CONSTRAINT "Promotion_gymId_fkey"
  FOREIGN KEY ("gymId") REFERENCES "Gym"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PromotionItem" ADD CONSTRAINT "PromotionItem_promotionId_gymId_fkey"
  FOREIGN KEY ("promotionId", "gymId") REFERENCES "Promotion"("id", "gymId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PromotionItem" ADD CONSTRAINT "PromotionItem_productId_gymId_fkey"
  FOREIGN KEY ("productId", "gymId") REFERENCES "Product"("id", "gymId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PromotionItem" ADD CONSTRAINT "PromotionItem_planId_gymId_fkey"
  FOREIGN KEY ("planId", "gymId") REFERENCES "MembershipPlan"("id", "gymId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Membership" ADD CONSTRAINT "Membership_promotionId_gymId_fkey"
  FOREIGN KEY ("promotionId", "gymId") REFERENCES "Promotion"("id", "gymId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Sale" ADD CONSTRAINT "Sale_promotionId_gymId_fkey"
  FOREIGN KEY ("promotionId", "gymId") REFERENCES "Promotion"("id", "gymId") ON DELETE RESTRICT ON UPDATE CASCADE;
