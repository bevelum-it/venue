-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateTable
CREATE TABLE "Venue" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "nameBn" TEXT,
    "slug" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING_KYC',
    "city" TEXT NOT NULL DEFAULT 'Sylhet',
    "area" TEXT NOT NULL,
    "address" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "whatsapp" TEXT,
    "email" TEXT,
    "description" TEXT NOT NULL,
    "descriptionBn" TEXT,
    "logoUrl" TEXT,
    "coverImageUrl" TEXT,
    "galleryJson" TEXT NOT NULL DEFAULT '[]',
    "operatingHours" TEXT NOT NULL DEFAULT '09:00 AM - 11:30 PM',
    "priceVisibility" TEXT NOT NULL DEFAULT 'EXACT',
    "vatPercent" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "defaultSecurityDeposit" INTEGER NOT NULL DEFAULT 20000,
    "specialDatesJson" TEXT NOT NULL DEFAULT '{}',
    "kycTradeLicense" TEXT,
    "kycTinNumber" TEXT,
    "kycNotes" TEXT,
    "subscriptionPlan" TEXT NOT NULL DEFAULT 'PILOT',
    "subscriptionStatus" TEXT NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Venue_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT,
    "phone" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "twoFactorEnabled" BOOLEAN NOT NULL DEFAULT false,
    "twoFactorCode" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "venueId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Hall" (
    "id" TEXT NOT NULL,
    "venueId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "nameBn" TEXT,
    "description" TEXT,
    "imagesJson" TEXT NOT NULL DEFAULT '[]',
    "capacityDining" INTEGER NOT NULL,
    "capacityWaiting" INTEGER NOT NULL,
    "capacitySeminar" INTEGER NOT NULL,
    "sizeSqFt" INTEGER NOT NULL DEFAULT 4000,
    "facilitiesJson" TEXT NOT NULL DEFAULT '[]',
    "basePriceDay" INTEGER NOT NULL,
    "basePriceNight" INTEGER NOT NULL,
    "basePriceFullDay" INTEGER NOT NULL,
    "weekendSurchargePercent" DOUBLE PRECISION NOT NULL DEFAULT 15,
    "peakSeasonSurchargePercent" DOUBLE PRECISION NOT NULL DEFAULT 20,
    "lognoSurchargePercent" DOUBLE PRECISION NOT NULL DEFAULT 25,
    "offSeasonDiscountPercent" DOUBLE PRECISION NOT NULL DEFAULT 10,
    "acIncludedHours" INTEGER NOT NULL DEFAULT 5,
    "acExtraHourRate" INTEGER NOT NULL DEFAULT 2500,
    "overtimeHourRate" INTEGER NOT NULL DEFAULT 5000,
    "isPublic" BOOLEAN NOT NULL DEFAULT true,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Hall_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EventPackage" (
    "id" TEXT NOT NULL,
    "venueId" TEXT NOT NULL,
    "hallId" TEXT,
    "name" TEXT NOT NULL,
    "nameBn" TEXT,
    "eventType" TEXT NOT NULL,
    "slotType" TEXT NOT NULL,
    "price" INTEGER NOT NULL,
    "outsideCateringCharge" INTEGER NOT NULL DEFAULT 0,
    "lightingCharge" INTEGER NOT NULL DEFAULT 0,
    "decorationCharge" INTEGER NOT NULL DEFAULT 0,
    "inclusionsJson" TEXT NOT NULL DEFAULT '[]',
    "isPublic" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EventPackage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Customer" (
    "id" TEXT NOT NULL,
    "venueId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "whatsapp" TEXT,
    "email" TEXT,
    "address" TEXT,
    "internalNotes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Customer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Booking" (
    "id" TEXT NOT NULL,
    "venueId" TEXT NOT NULL,
    "hallId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "packageId" TEXT,
    "referenceCode" TEXT NOT NULL,
    "trackingToken" TEXT NOT NULL,
    "eventDate" TEXT NOT NULL,
    "timeSlot" TEXT NOT NULL,
    "customStartTime" TEXT,
    "customEndTime" TEXT,
    "eventType" TEXT NOT NULL,
    "guestCount" INTEGER NOT NULL DEFAULT 300,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "isBlockedDate" BOOLEAN NOT NULL DEFAULT false,
    "source" TEXT NOT NULL DEFAULT 'PUBLIC_WEB',
    "holdExpiresAt" TIMESTAMP(3),
    "rentAmount" INTEGER NOT NULL,
    "addonsJson" TEXT NOT NULL DEFAULT '{}',
    "discountAmount" INTEGER NOT NULL DEFAULT 0,
    "vatAmount" INTEGER NOT NULL DEFAULT 0,
    "totalRentPayable" INTEGER NOT NULL,
    "securityDepositRequired" INTEGER NOT NULL DEFAULT 0,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Booking_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HallSlotLock" (
    "id" TEXT NOT NULL,
    "hallId" TEXT NOT NULL,
    "eventDate" TEXT NOT NULL,
    "slotUnit" TEXT NOT NULL,
    "bookingId" TEXT NOT NULL,

    CONSTRAINT "HallSlotLock_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PaymentTransaction" (
    "id" TEXT NOT NULL,
    "venueId" TEXT NOT NULL,
    "bookingId" TEXT NOT NULL,
    "receiptNumber" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "method" TEXT NOT NULL,
    "transactionRef" TEXT,
    "paidAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "recordedByName" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PaymentTransaction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NotificationLog" (
    "id" TEXT NOT NULL,
    "venueId" TEXT NOT NULL,
    "bookingId" TEXT,
    "channel" TEXT NOT NULL,
    "recipient" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "whatsappUrl" TEXT,
    "isRead" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "NotificationLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL,
    "venueId" TEXT,
    "actorId" TEXT,
    "actorName" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "targetType" TEXT NOT NULL,
    "targetId" TEXT,
    "details" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Venue_slug_key" ON "Venue"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "User_phone_key" ON "User"("phone");

-- CreateIndex
CREATE INDEX "User_venueId_idx" ON "User"("venueId");

-- CreateIndex
CREATE INDEX "Hall_venueId_idx" ON "Hall"("venueId");

-- CreateIndex
CREATE INDEX "EventPackage_venueId_idx" ON "EventPackage"("venueId");

-- CreateIndex
CREATE INDEX "Customer_venueId_idx" ON "Customer"("venueId");

-- CreateIndex
CREATE UNIQUE INDEX "Customer_venueId_phone_key" ON "Customer"("venueId", "phone");

-- CreateIndex
CREATE UNIQUE INDEX "Booking_referenceCode_key" ON "Booking"("referenceCode");

-- CreateIndex
CREATE UNIQUE INDEX "Booking_trackingToken_key" ON "Booking"("trackingToken");

-- CreateIndex
CREATE INDEX "Booking_venueId_eventDate_idx" ON "Booking"("venueId", "eventDate");

-- CreateIndex
CREATE INDEX "Booking_hallId_eventDate_idx" ON "Booking"("hallId", "eventDate");

-- CreateIndex
CREATE INDEX "HallSlotLock_bookingId_idx" ON "HallSlotLock"("bookingId");

-- CreateIndex
CREATE UNIQUE INDEX "HallSlotLock_hallId_eventDate_slotUnit_key" ON "HallSlotLock"("hallId", "eventDate", "slotUnit");

-- CreateIndex
CREATE UNIQUE INDEX "PaymentTransaction_receiptNumber_key" ON "PaymentTransaction"("receiptNumber");

-- CreateIndex
CREATE INDEX "PaymentTransaction_venueId_idx" ON "PaymentTransaction"("venueId");

-- CreateIndex
CREATE INDEX "PaymentTransaction_bookingId_idx" ON "PaymentTransaction"("bookingId");

-- CreateIndex
CREATE INDEX "NotificationLog_venueId_idx" ON "NotificationLog"("venueId");

-- CreateIndex
CREATE INDEX "AuditLog_venueId_idx" ON "AuditLog"("venueId");

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_venueId_fkey" FOREIGN KEY ("venueId") REFERENCES "Venue"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Hall" ADD CONSTRAINT "Hall_venueId_fkey" FOREIGN KEY ("venueId") REFERENCES "Venue"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventPackage" ADD CONSTRAINT "EventPackage_venueId_fkey" FOREIGN KEY ("venueId") REFERENCES "Venue"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventPackage" ADD CONSTRAINT "EventPackage_hallId_fkey" FOREIGN KEY ("hallId") REFERENCES "Hall"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Customer" ADD CONSTRAINT "Customer_venueId_fkey" FOREIGN KEY ("venueId") REFERENCES "Venue"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Booking" ADD CONSTRAINT "Booking_venueId_fkey" FOREIGN KEY ("venueId") REFERENCES "Venue"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Booking" ADD CONSTRAINT "Booking_hallId_fkey" FOREIGN KEY ("hallId") REFERENCES "Hall"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Booking" ADD CONSTRAINT "Booking_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Booking" ADD CONSTRAINT "Booking_packageId_fkey" FOREIGN KEY ("packageId") REFERENCES "EventPackage"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HallSlotLock" ADD CONSTRAINT "HallSlotLock_hallId_fkey" FOREIGN KEY ("hallId") REFERENCES "Hall"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HallSlotLock" ADD CONSTRAINT "HallSlotLock_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "Booking"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentTransaction" ADD CONSTRAINT "PaymentTransaction_venueId_fkey" FOREIGN KEY ("venueId") REFERENCES "Venue"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentTransaction" ADD CONSTRAINT "PaymentTransaction_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "Booking"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NotificationLog" ADD CONSTRAINT "NotificationLog_venueId_fkey" FOREIGN KEY ("venueId") REFERENCES "Venue"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NotificationLog" ADD CONSTRAINT "NotificationLog_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "Booking"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_venueId_fkey" FOREIGN KEY ("venueId") REFERENCES "Venue"("id") ON DELETE SET NULL ON UPDATE CASCADE;

