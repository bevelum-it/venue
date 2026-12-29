ALTER TABLE "Booking" ADD COLUMN "customerName" TEXT;
-- Old bookings keep the name they show today.
UPDATE "Booking" b SET "customerName" = c."name" FROM "Customer" c WHERE c."id" = b."customerId" AND NOT b."isBlockedDate";
