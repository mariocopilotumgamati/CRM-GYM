-- Correct the declared count without modifying/reopening historical CashShift rows.
CREATE TABLE "CashClosingCorrection" (
 "id" TEXT PRIMARY KEY,
 "gymId" TEXT NOT NULL REFERENCES "Gym"(id) ON DELETE RESTRICT ON UPDATE CASCADE,
 "cashShiftId" TEXT NOT NULL,
 "actorId" TEXT NOT NULL,
 "requestKey" UUID NOT NULL UNIQUE,
 "revision" INTEGER NOT NULL,
 "expected" DECIMAL(12,2) NOT NULL,
 "previousCounted" DECIMAL(12,2) NOT NULL,
 "previousDifference" DECIMAL(12,2) NOT NULL,
 "counted" DECIMAL(12,2) NOT NULL,
 "difference" DECIMAL(12,2) NOT NULL,
 "reason" VARCHAR(500) NOT NULL,
 "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE ("cashShiftId", revision),
 FOREIGN KEY ("cashShiftId", "gymId") REFERENCES "CashShift"(id, "gymId") ON DELETE RESTRICT ON UPDATE CASCADE,
 FOREIGN KEY ("actorId", "gymId") REFERENCES "User"(id, "gymId") ON DELETE RESTRICT ON UPDATE CASCADE,
 CONSTRAINT "closing_correction_values" CHECK (
   revision > 0 AND expected >= 0 AND "previousCounted" >= 0 AND counted >= 0
   AND difference = counted - expected AND "previousDifference" = "previousCounted" - expected
   AND counted <> "previousCounted" AND length(trim(reason)) >= 10
 )
);
CREATE INDEX "CashClosingCorrection_gymId_createdAt_idx" ON "CashClosingCorrection"("gymId", "createdAt");
CREATE FUNCTION reject_closing_correction_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 RAISE EXCEPTION 'Cash closing correction is immutable';
END;
$$;
CREATE TRIGGER closing_correction_immutable BEFORE UPDATE OR DELETE ON "CashClosingCorrection"
 FOR EACH ROW EXECUTE FUNCTION reject_closing_correction_mutation();
