import { PrismaClient } from "@prisma/client";
// Vercel's own Postgres integrations use these other names.
const databaseUrl =
  process.env.DATABASE_URL || process.env.POSTGRES_PRISMA_URL || process.env.POSTGRES_URL;

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    datasourceUrl: databaseUrl,
    // Who checked a fact is for admins only, so no query returns it unless it asks.
    omit: { hall: { verifiedByJson: true }, venue: { verifiedBy: true, tradeLicenceCheckedBy: true } },
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
