ALTER TABLE "OfficialMessage"
  ADD COLUMN "qrVersion" INTEGER,
  ADD COLUMN "mediaId" VARCHAR(128),
  ADD COLUMN "attempts" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "nextAttemptAt" TIMESTAMPTZ(3),
  ADD CONSTRAINT "OfficialMessage_attempts_check" CHECK ("attempts" BETWEEN 0 AND 3);

ALTER TABLE "OfficialMessage" DROP CONSTRAINT "OfficialMessage_source_check";
ALTER TABLE "OfficialMessage" ADD CONSTRAINT "OfficialMessage_source_check" CHECK (
  ("source" = 'MANUAL' AND "actorId" IS NOT NULL AND "membershipId" IS NULL AND "reminderDate" IS NULL AND "scheduleKey" IS NULL AND "qrVersion" IS NULL)
  OR
  ("source" = 'MEMBERSHIP_REMINDER' AND "actorId" IS NULL AND "membershipId" IS NOT NULL AND "reminderDate" IS NOT NULL AND "scheduleKey" IS NOT NULL AND "qrVersion" IS NULL)
  OR
  ("source" = 'QR_WELCOME' AND "actorId" IS NOT NULL AND "membershipId" IS NULL AND "reminderDate" IS NULL AND "scheduleKey" IS NOT NULL AND "qrVersion" > 0 AND "qrVersion" IS NOT NULL)
);
