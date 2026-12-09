ALTER TABLE "Membership" ADD COLUMN "stateVersion" INTEGER NOT NULL DEFAULT 0;
CREATE TABLE "MembershipStateEvent" (
 "id" TEXT PRIMARY KEY, "gymId" TEXT NOT NULL, "membershipId" TEXT NOT NULL, "actorId" TEXT NOT NULL,
 "requestKey" UUID NOT NULL UNIQUE, "revision" INTEGER NOT NULL, "operation" VARCHAR(10) NOT NULL,
 "reason" VARCHAR(500) NOT NULL, "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE ("membershipId", "revision"),
 FOREIGN KEY ("membershipId","gymId") REFERENCES "Membership"(id,"gymId") ON DELETE RESTRICT ON UPDATE CASCADE,
 FOREIGN KEY ("actorId","gymId") REFERENCES "User"(id,"gymId") ON DELETE RESTRICT ON UPDATE CASCADE,
 CHECK (revision > 0 AND operation IN ('FREEZE','RESUME') AND length(trim(reason)) >= 10)
);
CREATE TABLE "CustomerPhoto" (
 "id" TEXT PRIMARY KEY, "gymId" TEXT NOT NULL, "customerId" TEXT NOT NULL UNIQUE,
 "bytes" BYTEA NOT NULL, "mimeType" VARCHAR(40) NOT NULL, "updatedAt" TIMESTAMPTZ(3) NOT NULL,
 UNIQUE ("customerId", "gymId"),
 FOREIGN KEY ("customerId","gymId") REFERENCES "Customer"(id,"gymId") ON DELETE RESTRICT ON UPDATE CASCADE,
 CHECK (octet_length(bytes) BETWEEN 1 AND 2097152 AND "mimeType" IN ('image/png','image/jpeg'))
);
CREATE TRIGGER membership_state_immutable BEFORE UPDATE OR DELETE ON "MembershipStateEvent"
 FOR EACH ROW EXECUTE FUNCTION reject_compensation_mutation();
