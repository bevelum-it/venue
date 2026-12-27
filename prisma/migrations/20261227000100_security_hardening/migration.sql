-- AlterTable
ALTER TABLE "User" DROP COLUMN "twoFactorCode",
ADD COLUMN     "sessionVersion" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "twoFactorLastStep" INTEGER,
ADD COLUMN     "twoFactorSecret" TEXT;

-- CreateTable
CREATE TABLE "RateLimit" (
    "key" TEXT NOT NULL,
    "count" INTEGER NOT NULL,
    "resetAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RateLimit_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE INDEX "RateLimit_resetAt_idx" ON "RateLimit"("resetAt");

-- CreateIndex
CREATE INDEX "Booking_customerId_idx" ON "Booking"("customerId");

-- CreateIndex
CREATE INDEX "Booking_status_holdExpiresAt_idx" ON "Booking"("status", "holdExpiresAt");


-- The old 2FA accepted a fixed demo code, so nobody has a real second factor yet.
UPDATE "User" SET "twoFactorEnabled" = false;

-- Reject bad values even if application code misses them.
ALTER TABLE "User" ADD CONSTRAINT "User_role_check"
  CHECK ("role" IN ('SUPER_ADMIN','VENUE_OWNER','VENUE_MANAGER','RECEPTIONIST','FINANCE_STAFF'));
ALTER TABLE "Venue" ADD CONSTRAINT "Venue_status_check"
  CHECK ("status" IN ('PENDING_KYC','VERIFIED','SUSPENDED','REJECTED'));
ALTER TABLE "Booking" ADD CONSTRAINT "Booking_status_check"
  CHECK ("status" IN ('PENDING','ON_HOLD','CONFIRMED','COMPLETED','CANCELLED','REJECTED'));
ALTER TABLE "Booking" ADD CONSTRAINT "Booking_timeSlot_check"
  CHECK ("timeSlot" IN ('DAY','NIGHT','FULL_DAY','CUSTOM'));
ALTER TABLE "Booking" ADD CONSTRAINT "Booking_eventDate_check"
  CHECK ("eventDate" ~ '^\d{4}-\d{2}-\d{2}$');
ALTER TABLE "Booking" ADD CONSTRAINT "Booking_amounts_check"
  CHECK ("rentAmount" >= 0 AND "totalRentPayable" >= 0 AND "securityDepositRequired" >= 0);
ALTER TABLE "HallSlotLock" ADD CONSTRAINT "HallSlotLock_slotUnit_check"
  CHECK ("slotUnit" IN ('DAY','NIGHT'));
ALTER TABLE "PaymentTransaction" ADD CONSTRAINT "PaymentTransaction_amount_check"
  CHECK ("amount" > 0);
ALTER TABLE "PaymentTransaction" ADD CONSTRAINT "PaymentTransaction_category_check"
  CHECK ("category" IN ('RENT_ADVANCE','RENT_PARTIAL','RENT_FINAL','SECURITY_DEPOSIT','DEPOSIT_REFUND'));
