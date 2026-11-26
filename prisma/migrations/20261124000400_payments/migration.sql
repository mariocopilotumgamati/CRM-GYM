-- CreateEnum
CREATE TYPE "PaymentMethod" AS ENUM ('CASH', 'TRANSFER');

-- CreateEnum
CREATE TYPE "PaymentStatus" AS ENUM ('PENDING', 'CONFIRMED', 'REJECTED');

-- CreateTable
CREATE TABLE "Payment" (
    "id" TEXT NOT NULL,
    "gymId" TEXT NOT NULL,
    "membershipId" TEXT NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "method" "PaymentMethod" NOT NULL,
    "status" "PaymentStatus" NOT NULL,
    "reference" VARCHAR(120),
    "requestKey" UUID NOT NULL,
    "recordedById" TEXT NOT NULL,
    "decidedById" TEXT,
    "decidedAt" TIMESTAMPTZ(3),
    "rejectionReason" VARCHAR(500),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Payment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PaymentEvidence" (
    "id" TEXT NOT NULL,
    "gymId" TEXT NOT NULL,
    "paymentId" TEXT NOT NULL,
    "mimeType" VARCHAR(30) NOT NULL,
    "bytes" BYTEA NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PaymentEvidence_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Payment_requestKey_key" ON "Payment"("requestKey");

-- CreateIndex
CREATE INDEX "Payment_gymId_status_createdAt_idx" ON "Payment"("gymId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "Payment_gymId_membershipId_idx" ON "Payment"("gymId", "membershipId");

-- CreateIndex
CREATE UNIQUE INDEX "Payment_id_gymId_key" ON "Payment"("id", "gymId");

-- CreateIndex
CREATE UNIQUE INDEX "PaymentEvidence_paymentId_key" ON "PaymentEvidence"("paymentId");

-- CreateIndex
CREATE UNIQUE INDEX "PaymentEvidence_paymentId_gymId_key" ON "PaymentEvidence"("paymentId", "gymId");

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_gymId_fkey" FOREIGN KEY ("gymId") REFERENCES "Gym"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_membershipId_gymId_fkey" FOREIGN KEY ("membershipId", "gymId") REFERENCES "Membership"("id", "gymId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_recordedById_gymId_fkey" FOREIGN KEY ("recordedById", "gymId") REFERENCES "User"("id", "gymId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_decidedById_gymId_fkey" FOREIGN KEY ("decidedById", "gymId") REFERENCES "User"("id", "gymId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentEvidence" ADD CONSTRAINT "PaymentEvidence_paymentId_gymId_fkey" FOREIGN KEY ("paymentId", "gymId") REFERENCES "Payment"("id", "gymId") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE UNIQUE INDEX "one_live_payment_per_membership" ON "Payment" ("gymId", "membershipId") WHERE "status" IN ('PENDING','CONFIRMED');
ALTER TABLE "Payment" ADD CONSTRAINT "payment_amount_nonnegative" CHECK (amount >= 0);
ALTER TABLE "Payment" ADD CONSTRAINT "payment_decision_state" CHECK ((status = 'PENDING' AND "decidedById" IS NULL AND "decidedAt" IS NULL) OR (status <> 'PENDING' AND "decidedById" IS NOT NULL AND "decidedAt" IS NOT NULL));
ALTER TABLE "Payment" ADD CONSTRAINT "payment_method_state" CHECK ((method = 'CASH' AND status = 'CONFIRMED') OR (method = 'TRANSFER' AND length(trim(reference)) >= 3 AND reference IS NOT NULL));
ALTER TABLE "Payment" ADD CONSTRAINT "payment_rejection_reason" CHECK (status <> 'REJECTED' OR ("rejectionReason" IS NOT NULL AND length(trim("rejectionReason")) >= 10));
ALTER TABLE "PaymentEvidence" ADD CONSTRAINT "payment_evidence_size_type" CHECK (octet_length(bytes) BETWEEN 1 AND 2097152 AND "mimeType" IN ('image/png','image/jpeg'));
