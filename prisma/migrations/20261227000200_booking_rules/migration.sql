-- AlterTable
ALTER TABLE "Booking" ADD COLUMN     "cancelReason" TEXT,
ADD COLUMN     "instalmentPlanJson" TEXT NOT NULL DEFAULT '[]',
ADD COLUMN     "policyAcceptedAt" TIMESTAMP(3),
ADD COLUMN     "priceBreakdownJson" TEXT,
ADD COLUMN     "refundDueAmount" INTEGER,
ADD COLUMN     "refundPolicyJson" TEXT;

-- AlterTable
ALTER TABLE "Hall" ADD COLUMN     "chargesJson" TEXT NOT NULL DEFAULT '[]',
ADD COLUMN     "cleaningGapMinutes" INTEGER NOT NULL DEFAULT 120,
ADD COLUMN     "dayEnd" TEXT NOT NULL DEFAULT '16:00',
ADD COLUMN     "dayStart" TEXT NOT NULL DEFAULT '10:00',
ADD COLUMN     "holdHours" INTEGER NOT NULL DEFAULT 48,
ADD COLUMN     "nightEnd" TEXT NOT NULL DEFAULT '23:30',
ADD COLUMN     "nightStart" TEXT NOT NULL DEFAULT '18:00',
ADD COLUMN     "plateCostEstimate" INTEGER;

-- AlterTable
ALTER TABLE "PaymentTransaction" ADD COLUMN     "reversesId" TEXT;

-- AlterTable
ALTER TABLE "Venue" ADD COLUMN     "instalmentPlanJson" TEXT NOT NULL DEFAULT '[]',
ADD COLUMN     "pricesIncludeVat" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "quoteValidDays" INTEGER NOT NULL DEFAULT 7,
ADD COLUMN     "refundPolicyJson" TEXT;

-- CreateTable
CREATE TABLE "WaitlistEntry" (
    "id" TEXT NOT NULL,
    "venueId" TEXT NOT NULL,
    "hallId" TEXT NOT NULL,
    "eventDate" TEXT NOT NULL,
    "timeSlot" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'WAITING',
    "offerExpiresAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WaitlistEntry_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "WaitlistEntry_venueId_eventDate_idx" ON "WaitlistEntry"("venueId", "eventDate");

-- CreateIndex
CREATE INDEX "WaitlistEntry_status_offerExpiresAt_idx" ON "WaitlistEntry"("status", "offerExpiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "WaitlistEntry_hallId_eventDate_timeSlot_phone_key" ON "WaitlistEntry"("hallId", "eventDate", "timeSlot", "phone");

-- CreateIndex
CREATE UNIQUE INDEX "PaymentTransaction_reversesId_key" ON "PaymentTransaction"("reversesId");

-- AddForeignKey
ALTER TABLE "PaymentTransaction" ADD CONSTRAINT "PaymentTransaction_reversesId_fkey" FOREIGN KEY ("reversesId") REFERENCES "PaymentTransaction"("id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WaitlistEntry" ADD CONSTRAINT "WaitlistEntry_venueId_fkey" FOREIGN KEY ("venueId") REFERENCES "Venue"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WaitlistEntry" ADD CONSTRAINT "WaitlistEntry_hallId_fkey" FOREIGN KEY ("hallId") REFERENCES "Hall"("id") ON DELETE CASCADE ON UPDATE CASCADE;


ALTER TABLE "PaymentTransaction" DROP CONSTRAINT "PaymentTransaction_category_check";
ALTER TABLE "PaymentTransaction" ADD CONSTRAINT "PaymentTransaction_category_check"
  CHECK ("category" IN ('RENT_ADVANCE','RENT_PARTIAL','RENT_FINAL','RENT_REFUND','SECURITY_DEPOSIT','DEPOSIT_REFUND'));
ALTER TABLE "Booking" ADD CONSTRAINT "Booking_cancelReason_check"
  CHECK ("cancelReason" IN ('CUSTOMER','VENUE','DISASTER'));
ALTER TABLE "Booking" ADD CONSTRAINT "Booking_refundDue_check" CHECK ("refundDueAmount" >= 0);
ALTER TABLE "Hall" ADD CONSTRAINT "Hall_booking_rules_check"
  CHECK ("cleaningGapMinutes" >= 0 AND "holdHours" > 0 AND "plateCostEstimate" >= 0);
ALTER TABLE "WaitlistEntry" ADD CONSTRAINT "WaitlistEntry_values_check"
  CHECK ("status" IN ('WAITING','OFFERED','EXPIRED','BOOKED')
    AND "timeSlot" IN ('DAY','NIGHT','FULL_DAY')
    AND "eventDate" ~ '^\d{4}-\d{2}-\d{2}$');
