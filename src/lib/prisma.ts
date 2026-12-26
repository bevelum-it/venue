import { PrismaClient } from "@prisma/client";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

function resolveDatabaseUrl(): string {
  const configured = (
    process.env.DATABASE_URL ||
    process.env.POSTGRES_PRISMA_URL ||
    process.env.POSTGRES_URL ||
    process.env.STORAGE_DATABASE_URL ||
    ""
  ).trim();

  const isPostgres =
    configured.startsWith("postgres://") ||
    configured.startsWith("postgresql://") ||
    configured.startsWith("prisma+postgres://");

  if (isPostgres) {
    process.env.DATABASE_URL = configured;
    return configured;
  }

  // On Vercel serverless runtime (outside of `next build`), /var/task is read-only.
  // Copy the pre-seeded prisma/seed.db into writable os.tmpdir() (/tmp/venueflow.db) on cold start.
  if (process.env.VERCEL === "1" && process.env.VENUEFLOW_BUILDING !== "1") {
    const tmpDbPath = path.join(os.tmpdir(), "venueflow.db");
    if (!fs.existsSync(tmpDbPath)) {
      const candidates = [
        path.join(process.cwd(), "prisma", "seed.db"),
        path.join(process.cwd(), "prisma", "dev.db"),
      ];
      for (const candidate of candidates) {
        if (fs.existsSync(candidate)) {
          fs.copyFileSync(candidate, tmpDbPath);
          break;
        }
      }
    }
    const normalizedTmp = tmpDbPath.replace(/\\/g, "/");
    const runtimeUrl = `file:${normalizedTmp}`;
    process.env.DATABASE_URL = runtimeUrl;
    return runtimeUrl;
  }

  const fallback = configured || "file:./dev.db";
  process.env.DATABASE_URL = fallback;
  return fallback;
}

const resolvedDbUrl = resolveDatabaseUrl();

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    datasources: {
      db: {
        url: resolvedDbUrl,
      },
    },
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
