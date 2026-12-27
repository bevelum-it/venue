-- AlterTable
ALTER TABLE "Hall" ADD COLUMN     "factsJson" TEXT NOT NULL DEFAULT '{}',
ADD COLUMN     "verifiedJson" TEXT NOT NULL DEFAULT '{}',
ADD COLUMN     "verifiedByJson" TEXT NOT NULL DEFAULT '{}';

-- AlterTable
ALTER TABLE "Venue" ADD COLUMN     "verifiedAt" TIMESTAMP(3),
ADD COLUMN     "verifiedBy" TEXT,
ADD COLUMN     "tradeLicenceCheckedAt" TIMESTAMP(3),
ADD COLUMN     "tradeLicenceCheckedBy" TEXT;

-- Venues verified earlier get their date and admin from the audit log.
UPDATE "Venue" v SET "verifiedAt" = a."createdAt", "verifiedBy" = a."actorName"
FROM (SELECT DISTINCT ON ("targetId") "targetId", "createdAt", "actorName" FROM "AuditLog"
      WHERE "action" = 'VENUE_VERIFIED' ORDER BY "targetId", "createdAt" DESC) a
WHERE v."id" = a."targetId" AND v."status" = 'VERIFIED';
