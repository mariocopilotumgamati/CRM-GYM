-- NULL preserves the existing installation without imposing an unapproved expiry.
ALTER TABLE "Gym" ADD COLUMN "licenseUntil" TIMESTAMPTZ(3);
