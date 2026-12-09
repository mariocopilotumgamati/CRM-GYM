ALTER TABLE "Product" ADD COLUMN "barcode" VARCHAR(60);
ALTER TABLE "Product" ADD CONSTRAINT "Product_barcode_check"
 CHECK ("barcode" IS NULL OR (length("barcode") BETWEEN 1 AND 60 AND "barcode" = btrim("barcode") AND "barcode" ~ '^[ -~]+$'));
CREATE UNIQUE INDEX "Product_gymId_barcode_key" ON "Product"("gymId", "barcode");
