-- AlterTable
ALTER TABLE "WaitlistEntry" ADD COLUMN     "consentAt" TIMESTAMP(3),
ADD COLUMN     "consentVersion" TEXT;
