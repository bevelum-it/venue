import { PrismaClient } from "@prisma/client";
// Vercel's own Postgres integrations use these other names.
const databaseUrl =
  process.env.DATABASE_URL || process.env.POSTGRES_PRISMA_URL || process.env.POSTGRES_URL;

// The app works with calendar days as "YYYY-MM-DD"; write them back with dbDay().
const eventDay = {
  needs: { eventDate: true },
  compute: (row: { eventDate: Date }) => row.eventDate.toISOString().slice(0, 10),
} as const;

const createClient = () =>
  new PrismaClient({
    datasourceUrl: databaseUrl,
    // Who checked a fact is for admins only, so no query returns it unless it asks.
    omit: { hall: { verifiedByJson: true }, venue: { verifiedBy: true, tradeLicenceCheckedBy: true } },
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  }).$extends({
    result: { booking: { eventDate: eventDay }, hallSlotLock: { eventDate: eventDay }, waitlistEntry: { eventDate: eventDay } },
  });

const globalForPrisma = globalThis as unknown as {
  prisma: ReturnType<typeof createClient> | undefined;
};

export const prisma = globalForPrisma.prisma ?? createClient();

/** The client inside prisma.$transaction. */
export type Tx = Omit<typeof prisma, "$connect" | "$disconnect" | "$on" | "$transaction" | "$extends">;

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
