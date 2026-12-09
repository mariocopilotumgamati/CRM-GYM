CREATE TABLE "ProductImage" (
  "id" TEXT NOT NULL,
  "gymId" TEXT NOT NULL,
  "productId" TEXT NOT NULL,
  "bytes" BYTEA NOT NULL,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "ProductImage_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "ProductImage_productId_key" ON "ProductImage"("productId");
CREATE UNIQUE INDEX "ProductImage_productId_gymId_key" ON "ProductImage"("productId", "gymId");
ALTER TABLE "ProductImage" ADD CONSTRAINT "ProductImage_productId_gymId_fkey"
  FOREIGN KEY ("productId", "gymId") REFERENCES "Product"("id", "gymId") ON DELETE RESTRICT ON UPDATE CASCADE;
