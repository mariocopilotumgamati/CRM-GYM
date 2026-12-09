CREATE TABLE "Expense" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "gymId" TEXT NOT NULL,
  "category" VARCHAR(80) NOT NULL,
  "description" VARCHAR(500) NOT NULL,
  "amount" DECIMAL(12,2) NOT NULL CHECK ("amount" > 0),
  "paidAt" TIMESTAMPTZ(3) NOT NULL,
  "method" "PaymentMethod" NOT NULL,
  "requestKey" UUID NOT NULL,
  "createdById" TEXT NOT NULL,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "voidedAt" TIMESTAMPTZ(3),
  "voidRequestKey" UUID,
  "voidReason" VARCHAR(500),
  "voidedById" TEXT,
  CONSTRAINT "Expense_void_complete" CHECK (
    ("voidedAt" IS NULL AND "voidRequestKey" IS NULL AND "voidReason" IS NULL AND "voidedById" IS NULL) OR
    ("voidedAt" IS NOT NULL AND "voidRequestKey" IS NOT NULL AND "voidReason" IS NOT NULL AND "voidedById" IS NOT NULL)
  ),
  CONSTRAINT "Expense_gymId_fkey" FOREIGN KEY ("gymId") REFERENCES "Gym"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "Expense_createdById_gymId_fkey" FOREIGN KEY ("createdById", "gymId") REFERENCES "User"("id", "gymId") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "Expense_voidedById_gymId_fkey" FOREIGN KEY ("voidedById", "gymId") REFERENCES "User"("id", "gymId") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "Expense_gymId_requestKey_key" ON "Expense"("gymId", "requestKey");
CREATE UNIQUE INDEX "Expense_gymId_voidRequestKey_key" ON "Expense"("gymId", "voidRequestKey");
CREATE INDEX "Expense_gymId_paidAt_idx" ON "Expense"("gymId", "paidAt");
