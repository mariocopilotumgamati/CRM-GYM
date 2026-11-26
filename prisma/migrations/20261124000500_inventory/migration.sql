-- CreateTable
CREATE TABLE "Product" (
    "id" TEXT NOT NULL,
    "gymId" TEXT NOT NULL,
    "sku" VARCHAR(60) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "category" VARCHAR(80) NOT NULL,
    "cost" DECIMAL(12,2) NOT NULL,
    "price" DECIMAL(12,2) NOT NULL,
    "stock" INTEGER NOT NULL DEFAULT 0,
    "minimumStock" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "Product_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Sale" (
    "id" TEXT NOT NULL,
    "gymId" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "requestKey" UUID NOT NULL,
    "total" DECIMAL(12,2) NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Sale_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SaleItem" (
    "id" TEXT NOT NULL,
    "gymId" TEXT NOT NULL,
    "saleId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "quantity" INTEGER NOT NULL,
    "price" DECIMAL(12,2) NOT NULL,
    "cost" DECIMAL(12,2) NOT NULL,

    CONSTRAINT "SaleItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SalePayment" (
    "id" TEXT NOT NULL,
    "gymId" TEXT NOT NULL,
    "saleId" TEXT NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "method" "PaymentMethod" NOT NULL DEFAULT 'CASH',
    "status" "PaymentStatus" NOT NULL DEFAULT 'CONFIRMED',
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SalePayment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InventoryMovement" (
    "id" TEXT NOT NULL,
    "gymId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "requestKey" UUID NOT NULL,
    "delta" INTEGER NOT NULL,
    "reason" VARCHAR(500) NOT NULL,
    "saleId" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InventoryMovement_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Product_gymId_isActive_name_idx" ON "Product"("gymId", "isActive", "name");

-- CreateIndex
CREATE UNIQUE INDEX "Product_id_gymId_key" ON "Product"("id", "gymId");

-- CreateIndex
CREATE UNIQUE INDEX "Product_gymId_sku_key" ON "Product"("gymId", "sku");

-- CreateIndex
CREATE UNIQUE INDEX "Sale_requestKey_key" ON "Sale"("requestKey");

-- CreateIndex
CREATE INDEX "Sale_gymId_createdAt_idx" ON "Sale"("gymId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Sale_id_gymId_key" ON "Sale"("id", "gymId");

-- CreateIndex
CREATE UNIQUE INDEX "SaleItem_saleId_productId_key" ON "SaleItem"("saleId", "productId");

-- CreateIndex
CREATE UNIQUE INDEX "SalePayment_saleId_key" ON "SalePayment"("saleId");

-- CreateIndex
CREATE UNIQUE INDEX "SalePayment_saleId_gymId_key" ON "SalePayment"("saleId", "gymId");

-- CreateIndex
CREATE UNIQUE INDEX "InventoryMovement_requestKey_key" ON "InventoryMovement"("requestKey");

-- CreateIndex
CREATE INDEX "InventoryMovement_gymId_productId_createdAt_idx" ON "InventoryMovement"("gymId", "productId", "createdAt");

-- AddForeignKey
ALTER TABLE "Product" ADD CONSTRAINT "Product_gymId_fkey" FOREIGN KEY ("gymId") REFERENCES "Gym"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Sale" ADD CONSTRAINT "Sale_gymId_fkey" FOREIGN KEY ("gymId") REFERENCES "Gym"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Sale" ADD CONSTRAINT "Sale_actorId_gymId_fkey" FOREIGN KEY ("actorId", "gymId") REFERENCES "User"("id", "gymId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SaleItem" ADD CONSTRAINT "SaleItem_saleId_gymId_fkey" FOREIGN KEY ("saleId", "gymId") REFERENCES "Sale"("id", "gymId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SaleItem" ADD CONSTRAINT "SaleItem_productId_gymId_fkey" FOREIGN KEY ("productId", "gymId") REFERENCES "Product"("id", "gymId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalePayment" ADD CONSTRAINT "SalePayment_saleId_gymId_fkey" FOREIGN KEY ("saleId", "gymId") REFERENCES "Sale"("id", "gymId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InventoryMovement" ADD CONSTRAINT "InventoryMovement_productId_gymId_fkey" FOREIGN KEY ("productId", "gymId") REFERENCES "Product"("id", "gymId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InventoryMovement" ADD CONSTRAINT "InventoryMovement_actorId_gymId_fkey" FOREIGN KEY ("actorId", "gymId") REFERENCES "User"("id", "gymId") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Product" ADD CONSTRAINT "product_limits" CHECK (stock BETWEEN 0 AND 1000000 AND "minimumStock" BETWEEN 0 AND 1000000 AND cost >= 0 AND price >= 0);
ALTER TABLE "Sale" ADD CONSTRAINT "sale_total_nonnegative" CHECK (total >= 0);
ALTER TABLE "SaleItem" ADD CONSTRAINT "sale_item_limits" CHECK (quantity BETWEEN 1 AND 10000 AND price >= 0 AND cost >= 0);
ALTER TABLE "SalePayment" ADD CONSTRAINT "sale_payment_cash_confirmed" CHECK (method = 'CASH' AND status = 'CONFIRMED' AND amount >= 0);
ALTER TABLE "InventoryMovement" ADD CONSTRAINT "inventory_delta_nonzero" CHECK (delta <> 0);
ALTER TABLE "InventoryMovement" ADD CONSTRAINT "inventory_sale_tenant" FOREIGN KEY ("saleId","gymId") REFERENCES "Sale" (id,"gymId") ON DELETE RESTRICT;
