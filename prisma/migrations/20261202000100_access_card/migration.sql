ALTER TABLE "Customer"
    ADD COLUMN "cardTokenHash" VARCHAR(64),
    ADD COLUMN "cardVersion" INTEGER NOT NULL DEFAULT 0;

CREATE UNIQUE INDEX "Customer_cardTokenHash_key" ON "Customer"("cardTokenHash");
ALTER TABLE "Customer" ADD CONSTRAINT "customer_card_version" CHECK ("cardVersion" >= 0);

ALTER TABLE "Attendance" DROP CONSTRAINT "attendance_valid_source";
ALTER TABLE "Attendance"
    ADD CONSTRAINT "attendance_valid_source" CHECK ("source" IN ('QR', 'CARD', 'MANUAL'));
