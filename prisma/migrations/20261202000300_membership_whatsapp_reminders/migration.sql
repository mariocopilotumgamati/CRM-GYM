ALTER TABLE "Membership"
  ADD CONSTRAINT "Membership_id_gymId_customerId_key"
  UNIQUE ("id", "gymId", "customerId");

ALTER TABLE "OfficialMessage"
  ALTER COLUMN "actorId" DROP NOT NULL,
  ADD COLUMN "membershipId" TEXT,
  ADD COLUMN "source" VARCHAR(32) NOT NULL DEFAULT 'MANUAL',
  ADD COLUMN "reminderDate" DATE,
  ADD COLUMN "scheduleKey" VARCHAR(180);

ALTER TABLE "OfficialMessage"
  ADD CONSTRAINT "OfficialMessage_membershipId_gymId_customerId_fkey"
  FOREIGN KEY ("membershipId", "gymId", "customerId")
  REFERENCES "Membership"("id", "gymId", "customerId")
  ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "OfficialMessage_source_check"
  CHECK (
    ("source" = 'MANUAL' AND "actorId" IS NOT NULL AND "membershipId" IS NULL AND "reminderDate" IS NULL AND "scheduleKey" IS NULL)
    OR
    ("source" = 'MEMBERSHIP_REMINDER' AND "actorId" IS NULL AND "membershipId" IS NOT NULL AND "reminderDate" IS NOT NULL AND "scheduleKey" IS NOT NULL)
  );

CREATE UNIQUE INDEX "OfficialMessage_scheduleKey_key"
  ON "OfficialMessage"("scheduleKey");
CREATE INDEX "OfficialMessage_gymId_membershipId_idx"
  ON "OfficialMessage"("gymId", "membershipId");
