-- Columns are converted in place. Any value that does not fit its new type stops the whole migration.
BEGIN;

-- The enum and date types replace these text checks
ALTER TABLE "Venue" DROP CONSTRAINT "Venue_status_check";
ALTER TABLE "Booking" DROP CONSTRAINT "Booking_status_check", DROP CONSTRAINT "Booking_eventDate_check";
ALTER TABLE "WaitlistEntry" DROP CONSTRAINT "WaitlistEntry_values_check",
  ADD CONSTRAINT "WaitlistEntry_timeSlot_check" CHECK ("timeSlot" IN ('DAY','NIGHT','FULL_DAY'));

-- Status columns become enums
CREATE TYPE "VenueStatus" AS ENUM ('PENDING_KYC', 'VERIFIED', 'SUSPENDED', 'REJECTED');
CREATE TYPE "SubscriptionStatus" AS ENUM ('ACTIVE', 'TRIAL', 'PAST_DUE', 'CANCELLED');
CREATE TYPE "BookingStatus" AS ENUM ('PENDING', 'ON_HOLD', 'CONFIRMED', 'COMPLETED', 'CANCELLED', 'REJECTED');
CREATE TYPE "WaitlistStatus" AS ENUM ('WAITING', 'OFFERED', 'EXPIRED', 'BOOKED');

ALTER TABLE "Venue"
  ALTER COLUMN "status" DROP DEFAULT,
  ALTER COLUMN "status" TYPE "VenueStatus" USING "status"::"VenueStatus",
  ALTER COLUMN "status" SET DEFAULT 'PENDING_KYC',
  ALTER COLUMN "subscriptionStatus" DROP DEFAULT,
  ALTER COLUMN "subscriptionStatus" TYPE "SubscriptionStatus" USING "subscriptionStatus"::"SubscriptionStatus",
  ALTER COLUMN "subscriptionStatus" SET DEFAULT 'ACTIVE';
ALTER TABLE "Booking"
  ALTER COLUMN "status" DROP DEFAULT,
  ALTER COLUMN "status" TYPE "BookingStatus" USING "status"::"BookingStatus",
  ALTER COLUMN "status" SET DEFAULT 'PENDING';
ALTER TABLE "WaitlistEntry"
  ALTER COLUMN "status" DROP DEFAULT,
  ALTER COLUMN "status" TYPE "WaitlistStatus" USING "status"::"WaitlistStatus",
  ALTER COLUMN "status" SET DEFAULT 'WAITING';

-- Event days become dates
ALTER TABLE "Booking" ALTER COLUMN "eventDate" TYPE DATE USING "eventDate"::DATE;
ALTER TABLE "HallSlotLock" ALTER COLUMN "eventDate" TYPE DATE USING "eventDate"::DATE;
ALTER TABLE "WaitlistEntry" ALTER COLUMN "eventDate" TYPE DATE USING "eventDate"::DATE;

-- JSON text becomes jsonb
ALTER TABLE "Venue"
  ALTER COLUMN "galleryJson" DROP DEFAULT,
  ALTER COLUMN "galleryJson" TYPE JSONB USING "galleryJson"::JSONB,
  ALTER COLUMN "galleryJson" SET DEFAULT '[]',
  ALTER COLUMN "refundPolicyJson" TYPE JSONB USING "refundPolicyJson"::JSONB,
  ALTER COLUMN "instalmentPlanJson" DROP DEFAULT,
  ALTER COLUMN "instalmentPlanJson" TYPE JSONB USING "instalmentPlanJson"::JSONB,
  ALTER COLUMN "instalmentPlanJson" SET DEFAULT '[]',
  ALTER COLUMN "specialDatesJson" DROP DEFAULT,
  ALTER COLUMN "specialDatesJson" TYPE JSONB USING "specialDatesJson"::JSONB,
  ALTER COLUMN "specialDatesJson" SET DEFAULT '{}';
ALTER TABLE "Hall"
  ALTER COLUMN "imagesJson" DROP DEFAULT,
  ALTER COLUMN "imagesJson" TYPE JSONB USING "imagesJson"::JSONB,
  ALTER COLUMN "imagesJson" SET DEFAULT '[]',
  ALTER COLUMN "facilitiesJson" DROP DEFAULT,
  ALTER COLUMN "facilitiesJson" TYPE JSONB USING "facilitiesJson"::JSONB,
  ALTER COLUMN "facilitiesJson" SET DEFAULT '[]',
  ALTER COLUMN "factsJson" DROP DEFAULT,
  ALTER COLUMN "factsJson" TYPE JSONB USING "factsJson"::JSONB,
  ALTER COLUMN "factsJson" SET DEFAULT '{}',
  ALTER COLUMN "verifiedJson" DROP DEFAULT,
  ALTER COLUMN "verifiedJson" TYPE JSONB USING "verifiedJson"::JSONB,
  ALTER COLUMN "verifiedJson" SET DEFAULT '{}',
  ALTER COLUMN "verifiedByJson" DROP DEFAULT,
  ALTER COLUMN "verifiedByJson" TYPE JSONB USING "verifiedByJson"::JSONB,
  ALTER COLUMN "verifiedByJson" SET DEFAULT '{}',
  ALTER COLUMN "chargesJson" DROP DEFAULT,
  ALTER COLUMN "chargesJson" TYPE JSONB USING "chargesJson"::JSONB,
  ALTER COLUMN "chargesJson" SET DEFAULT '[]';
ALTER TABLE "EventPackage"
  ALTER COLUMN "inclusionsJson" DROP DEFAULT,
  ALTER COLUMN "inclusionsJson" TYPE JSONB USING "inclusionsJson"::JSONB,
  ALTER COLUMN "inclusionsJson" SET DEFAULT '[]';
ALTER TABLE "Booking"
  ALTER COLUMN "addonsJson" DROP DEFAULT,
  ALTER COLUMN "addonsJson" TYPE JSONB USING "addonsJson"::JSONB,
  ALTER COLUMN "addonsJson" SET DEFAULT '{}',
  ALTER COLUMN "priceBreakdownJson" TYPE JSONB USING "priceBreakdownJson"::JSONB,
  ALTER COLUMN "refundPolicyJson" TYPE JSONB USING "refundPolicyJson"::JSONB,
  ALTER COLUMN "instalmentPlanJson" DROP DEFAULT,
  ALTER COLUMN "instalmentPlanJson" TYPE JSONB USING "instalmentPlanJson"::JSONB,
  ALTER COLUMN "instalmentPlanJson" SET DEFAULT '[]';

-- Tracking tokens: keep only a hash, so links already sent still open
DROP INDEX "Booking_trackingToken_key";
ALTER TABLE "Booking" RENAME COLUMN "trackingToken" TO "trackingTokenHash";
ALTER TABLE "Booking" ALTER COLUMN "trackingTokenHash" DROP NOT NULL;
UPDATE "Booking" SET "trackingTokenHash" = encode(sha256(convert_to("trackingTokenHash", 'UTF8')), 'hex');

COMMIT;
