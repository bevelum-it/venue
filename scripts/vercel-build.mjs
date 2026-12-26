import { execSync } from "node:child_process";

const pgUrl = (
  process.env.DATABASE_URL ||
  process.env.POSTGRES_PRISMA_URL ||
  process.env.POSTGRES_URL ||
  process.env.STORAGE_DATABASE_URL ||
  ""
).trim();

const directUrl = (
  process.env.DIRECT_URL ||
  process.env.POSTGRES_URL_NON_POOLING ||
  process.env.DATABASE_URL_UNPOOLED ||
  ""
).trim();

const isPostgres =
  pgUrl.startsWith("postgres://") ||
  pgUrl.startsWith("postgresql://") ||
  pgUrl.startsWith("prisma+postgres://");

const buildEnv = { ...process.env, VENUEFLOW_BUILDING: "1" };

if (!buildEnv.NEXT_PUBLIC_APP_URL) {
  if (buildEnv.VERCEL_PROJECT_PRODUCTION_URL) {
    buildEnv.NEXT_PUBLIC_APP_URL = `https://${buildEnv.VERCEL_PROJECT_PRODUCTION_URL}`;
  } else if (buildEnv.VERCEL_URL) {
    buildEnv.NEXT_PUBLIC_APP_URL = `https://${buildEnv.VERCEL_URL}`;
  }
}

function run(cmd) {
  console.log(`\n> ${cmd}`);
  execSync(cmd, { stdio: "inherit", env: buildEnv });
}

if (isPostgres) {
  buildEnv.DATABASE_URL = pgUrl;
  if (directUrl) {
    buildEnv.DIRECT_URL = directUrl;
  } else {
    delete buildEnv.DIRECT_URL;
  }
  console.log("PostgreSQL database URL detected. Building VenueFlow for PostgreSQL...");
} else {
  console.log(
    "No PostgreSQL DATABASE_URL detected. Building pre-seeded SQLite bundle (prisma/seed.db) for instant Vercel preview..."
  );
  buildEnv.DATABASE_URL = "file:./seed.db";
}

run("node scripts/prepare-db-provider.mjs");
run("npx prisma generate");
run("npx prisma db push");
run("npx tsx prisma/seed.ts");
run("npx next build");
