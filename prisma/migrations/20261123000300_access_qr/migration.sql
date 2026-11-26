-- AlterTable
ALTER TABLE "Customer" ADD COLUMN     "qrToken" VARCHAR(43),
ADD COLUMN     "qrVersion" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "Attendance" (
    "id" TEXT NOT NULL,
    "gymId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "membershipId" TEXT,
    "actorId" TEXT NOT NULL,
    "requestKey" UUID NOT NULL,
    "source" VARCHAR(10) NOT NULL,
    "isException" BOOLEAN NOT NULL DEFAULT false,
    "reason" VARCHAR(500),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Attendance_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Attendance_requestKey_key" ON "Attendance"("requestKey");

-- CreateIndex
CREATE INDEX "Attendance_gymId_createdAt_idx" ON "Attendance"("gymId", "createdAt");

-- CreateIndex
CREATE INDEX "Attendance_gymId_customerId_createdAt_idx" ON "Attendance"("gymId", "customerId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Customer_qrToken_key" ON "Customer"("qrToken");

-- CreateIndex
CREATE UNIQUE INDEX "Membership_id_gymId_key" ON "Membership"("id", "gymId");

-- AddForeignKey
ALTER TABLE "Attendance" ADD CONSTRAINT "Attendance_gymId_fkey" FOREIGN KEY ("gymId") REFERENCES "Gym"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Attendance" ADD CONSTRAINT "Attendance_customerId_gymId_fkey" FOREIGN KEY ("customerId", "gymId") REFERENCES "Customer"("id", "gymId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Attendance" ADD CONSTRAINT "Attendance_membershipId_gymId_fkey" FOREIGN KEY ("membershipId", "gymId") REFERENCES "Membership"("id", "gymId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Attendance" ADD CONSTRAINT "Attendance_actorId_gymId_fkey" FOREIGN KEY ("actorId", "gymId") REFERENCES "User"("id", "gymId") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Attendance" ADD CONSTRAINT "attendance_valid_source" CHECK ("source" IN ('QR', 'MANUAL'));
ALTER TABLE "Attendance" ADD CONSTRAINT "attendance_exception_reason" CHECK (("isException" AND "reason" IS NOT NULL AND length(trim("reason")) >= 10 AND "membershipId" IS NULL) OR (NOT "isException" AND "membershipId" IS NOT NULL AND "reason" IS NULL));
ALTER TABLE "Customer" ADD CONSTRAINT "customer_qr_version" CHECK ("qrVersion" >= 0);
