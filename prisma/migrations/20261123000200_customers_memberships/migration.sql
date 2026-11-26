-- CreateEnum
CREATE TYPE "MembershipStatus" AS ENUM ('PENDING', 'ACTIVE', 'EXPIRED', 'FROZEN', 'CANCELLED');

-- CreateTable
CREATE TABLE "Customer" (
    "id" TEXT NOT NULL,
    "gymId" TEXT NOT NULL,
    "code" VARCHAR(30) NOT NULL,
    "firstName" VARCHAR(80) NOT NULL,
    "middleName" VARCHAR(80) NOT NULL DEFAULT '',
    "lastName" VARCHAR(80) NOT NULL,
    "secondLastName" VARCHAR(80) NOT NULL DEFAULT '',
    "phone" VARCHAR(20) NOT NULL,
    "whatsapp" VARCHAR(20) NOT NULL DEFAULT '',
    "birthDate" DATE,
    "notes" VARCHAR(2000) NOT NULL DEFAULT '',
    "communicationConsent" BOOLEAN NOT NULL DEFAULT false,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Customer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MembershipPlan" (
    "id" TEXT NOT NULL,
    "gymId" TEXT NOT NULL,
    "name" VARCHAR(80) NOT NULL,
    "durationDays" INTEGER NOT NULL,
    "price" DECIMAL(12,2) NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "MembershipPlan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Membership" (
    "id" TEXT NOT NULL,
    "gymId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "planName" VARCHAR(80) NOT NULL,
    "startDate" DATE NOT NULL,
    "endDate" DATE NOT NULL,
    "appliedPrice" DECIMAL(12,2) NOT NULL,
    "status" "MembershipStatus" NOT NULL DEFAULT 'PENDING',
    "requestKey" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Membership_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Customer_gymId_isActive_lastName_idx" ON "Customer"("gymId", "isActive", "lastName");

-- CreateIndex
CREATE INDEX "Customer_gymId_phone_idx" ON "Customer"("gymId", "phone");

-- CreateIndex
CREATE UNIQUE INDEX "Customer_id_gymId_key" ON "Customer"("id", "gymId");

-- CreateIndex
CREATE UNIQUE INDEX "Customer_gymId_code_key" ON "Customer"("gymId", "code");

-- CreateIndex
CREATE INDEX "MembershipPlan_gymId_isActive_idx" ON "MembershipPlan"("gymId", "isActive");

-- CreateIndex
CREATE UNIQUE INDEX "MembershipPlan_id_gymId_key" ON "MembershipPlan"("id", "gymId");

-- CreateIndex
CREATE UNIQUE INDEX "MembershipPlan_gymId_name_key" ON "MembershipPlan"("gymId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "Membership_requestKey_key" ON "Membership"("requestKey");

-- CreateIndex
CREATE INDEX "Membership_gymId_customerId_startDate_idx" ON "Membership"("gymId", "customerId", "startDate");

-- CreateIndex
CREATE INDEX "Membership_gymId_status_endDate_idx" ON "Membership"("gymId", "status", "endDate");

-- AddForeignKey
ALTER TABLE "Customer" ADD CONSTRAINT "Customer_gymId_fkey" FOREIGN KEY ("gymId") REFERENCES "Gym"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MembershipPlan" ADD CONSTRAINT "MembershipPlan_gymId_fkey" FOREIGN KEY ("gymId") REFERENCES "Gym"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Membership" ADD CONSTRAINT "Membership_gymId_fkey" FOREIGN KEY ("gymId") REFERENCES "Gym"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Membership" ADD CONSTRAINT "Membership_customerId_gymId_fkey" FOREIGN KEY ("customerId", "gymId") REFERENCES "Customer"("id", "gymId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Membership" ADD CONSTRAINT "Membership_planId_gymId_fkey" FOREIGN KEY ("planId", "gymId") REFERENCES "MembershipPlan"("id", "gymId") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "MembershipPlan" ADD CONSTRAINT "plan_positive_duration_price" CHECK ("durationDays" BETWEEN 1 AND 3660 AND "price" >= 0);
ALTER TABLE "Membership" ADD CONSTRAINT "membership_valid_dates_price" CHECK ("endDate" >= "startDate" AND "appliedPrice" >= 0);
