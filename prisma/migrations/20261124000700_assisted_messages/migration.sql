-- AlterTable
ALTER TABLE "Gym" ADD COLUMN     "adminWhatsapp" VARCHAR(20) NOT NULL DEFAULT '',
ADD COLUMN     "contactVersion" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "whatsapp" VARCHAR(20) NOT NULL DEFAULT '';

-- CreateTable
CREATE TABLE "AssistedMessage" (
    "id" TEXT NOT NULL,
    "gymId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "requestKey" UUID NOT NULL,
    "phone" VARCHAR(20) NOT NULL,
    "body" VARCHAR(1000) NOT NULL,
    "status" VARCHAR(30) NOT NULL DEFAULT 'PREPARED',
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reportedAt" TIMESTAMPTZ(3),

    CONSTRAINT "AssistedMessage_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "AssistedMessage_requestKey_key" ON "AssistedMessage"("requestKey");

-- CreateIndex
CREATE INDEX "AssistedMessage_gymId_status_createdAt_idx" ON "AssistedMessage"("gymId", "status", "createdAt");

-- AddForeignKey
ALTER TABLE "AssistedMessage" ADD CONSTRAINT "AssistedMessage_gymId_fkey" FOREIGN KEY ("gymId") REFERENCES "Gym"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssistedMessage" ADD CONSTRAINT "AssistedMessage_customerId_gymId_fkey" FOREIGN KEY ("customerId", "gymId") REFERENCES "Customer"("id", "gymId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssistedMessage" ADD CONSTRAINT "AssistedMessage_actorId_gymId_fkey" FOREIGN KEY ("actorId", "gymId") REFERENCES "User"("id", "gymId") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "AssistedMessage" ADD CONSTRAINT "message_state" CHECK ((status='PREPARED' AND "reportedAt" IS NULL) OR (status IN ('MANUAL_REPORTED','CANCELLED') AND "reportedAt" IS NOT NULL));
