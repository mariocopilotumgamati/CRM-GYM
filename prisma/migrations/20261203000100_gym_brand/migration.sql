ALTER TABLE "Gym"
 ADD COLUMN "primaryColor" VARCHAR(7),
 ADD COLUMN "brandVersion" INTEGER NOT NULL DEFAULT 1,
 ADD CONSTRAINT "Gym_primaryColor_check" CHECK ("primaryColor" IS NULL OR "primaryColor" ~ '^#[0-9A-Fa-f]{6}$'),
 ADD CONSTRAINT "Gym_brandVersion_check" CHECK ("brandVersion" > 0);

CREATE TABLE "GymLogo" (
 "gymId" TEXT PRIMARY KEY,
 "bytes" BYTEA NOT NULL,
 "mimeType" VARCHAR(40) NOT NULL,
 "updatedAt" TIMESTAMPTZ(3) NOT NULL,
 CONSTRAINT "GymLogo_gymId_fkey" FOREIGN KEY ("gymId") REFERENCES "Gym"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 CONSTRAINT "GymLogo_file_check" CHECK (octet_length("bytes") BETWEEN 1 AND 524288 AND "mimeType" IN ('image/png','image/jpeg','image/webp'))
);
