CREATE TABLE "OfficialMessage" (
 id TEXT PRIMARY KEY,"gymId" TEXT NOT NULL,"actorId" TEXT NOT NULL,"customerId" TEXT NOT NULL,
 "requestKey" UUID NOT NULL UNIQUE,phone VARCHAR(20) NOT NULL,"phoneId" VARCHAR(80) NOT NULL,
 template VARCHAR(128) NOT NULL,language VARCHAR(20) NOT NULL,parameters JSONB NOT NULL,
 status VARCHAR(16) NOT NULL DEFAULT 'QUEUED',"providerId" TEXT UNIQUE,
 "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,"attemptedAt" TIMESTAMPTZ(3),
 FOREIGN KEY ("actorId","gymId") REFERENCES "User"(id,"gymId") ON DELETE RESTRICT ON UPDATE CASCADE,
 FOREIGN KEY ("customerId","gymId") REFERENCES "Customer"(id,"gymId") ON DELETE RESTRICT ON UPDATE CASCADE,
 CHECK (status IN ('QUEUED','SENDING','SUBMITTED','SENT','DELIVERED','READ','FAILED','UNKNOWN','CANCELLED'))
);
CREATE INDEX "OfficialMessage_gymId_status_createdAt_idx" ON "OfficialMessage"("gymId",status,"createdAt");
CREATE TABLE "WhatsAppReceipt" (id CHAR(64) PRIMARY KEY,"phoneId" VARCHAR(80) NOT NULL,"providerId" TEXT NOT NULL,status VARCHAR(16) NOT NULL,"occurredAt" TIMESTAMPTZ(3) NOT NULL);
CREATE INDEX "WhatsAppReceipt_phoneId_providerId_idx" ON "WhatsAppReceipt"("phoneId","providerId");
