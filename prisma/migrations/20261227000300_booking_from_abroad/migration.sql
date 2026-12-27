-- AlterTable
ALTER TABLE "Booking" ADD COLUMN     "representativeName" TEXT,
ADD COLUMN     "representativePhone" TEXT,
ADD COLUMN     "videoCallRequested" BOOLEAN NOT NULL DEFAULT false;

-- Customer numbers are now stored in international format: 017... becomes +88017...
UPDATE "Customer" SET "phone" = '+88' || "phone" WHERE "phone" ~ '^01[3-9][0-9]{8}$';
UPDATE "Customer" SET "whatsapp" = '+88' || "whatsapp" WHERE "whatsapp" ~ '^01[3-9][0-9]{8}$';
UPDATE "WaitlistEntry" SET "phone" = '+88' || "phone" WHERE "phone" ~ '^01[3-9][0-9]{8}$';
