import fs from "node:fs";
import path from "node:path";

const rootDir = process.cwd();
const sqliteSchemaPath = path.join(rootDir, "prisma", "schema.prisma");
const postgresSchemaPath = path.join(rootDir, "prisma", "schema.postgres.prisma");

const databaseUrl = (process.env.DATABASE_URL || "").trim();
const isPostgres =
  databaseUrl.startsWith("postgres://") ||
  databaseUrl.startsWith("postgresql://") ||
  databaseUrl.startsWith("prisma+postgres://");

if (isPostgres) {
  let content = fs.readFileSync(postgresSchemaPath, "utf8");
  const hasDirectUrl = Boolean((process.env.DIRECT_URL || "").trim());
  if (!hasDirectUrl) {
    // Allow single-URL providers (e.g., Railway / Neon direct) without failing validation
    content = content.replace(/^\s*directUrl\s*=\s*env\("DIRECT_URL"\)\r?\n/m, "");
  }
  fs.writeFileSync(sqliteSchemaPath, content, "utf8");
  console.log(
    `Configured Prisma schema for PostgreSQL${hasDirectUrl ? " (with directUrl)" : " (single URL mode)"}.`
  );
} else {
  console.log("Using SQLite Prisma schema.");
}
