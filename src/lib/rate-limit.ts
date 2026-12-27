import crypto from "crypto";
import { prisma } from "./prisma";
import { AuthError } from "./auth";

/** Counts one attempt and throws a 429 once `limit` is passed inside the window. */
export async function rateLimit(action: string, id: string, limit: number, windowSeconds: number) {
  const key = crypto.createHash("sha256").update(`${action}:${id}`).digest("hex");
  const [row] = await prisma.$queryRaw<{ count: number }[]>`
    INSERT INTO "RateLimit" ("key", "count", "resetAt")
    VALUES (${key}, 1, (now() AT TIME ZONE 'utc') + make_interval(secs => ${windowSeconds}::double precision))
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE WHEN "RateLimit"."resetAt" <= (now() AT TIME ZONE 'utc') THEN 1 ELSE "RateLimit"."count" + 1 END,
      "resetAt" = CASE WHEN "RateLimit"."resetAt" <= (now() AT TIME ZONE 'utc') THEN EXCLUDED."resetAt" ELSE "RateLimit"."resetAt" END
    RETURNING "count"`;

  if (row.count === 1) {
    await prisma.rateLimit.deleteMany({ where: { resetAt: { lt: new Date() } } });
  }
  if (row.count > limit) {
    throw new AuthError("Too many attempts. Please wait a few minutes and try again.", 429);
  }
}

// shortcut: trusts x-forwarded-for, which Vercel overwrites; behind another proxy, make sure it does too.
export function clientIp(headers: Headers): string {
  return headers.get("x-forwarded-for")?.split(",")[0].trim() || "unknown";
}
