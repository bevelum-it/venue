import { execSync } from "node:child_process";

const env = { ...process.env };
env.DATABASE_URL ||= env.POSTGRES_PRISMA_URL || env.POSTGRES_URL || "";
env.DIRECT_URL ||=
  env.DATABASE_URL_UNPOOLED || env.POSTGRES_URL_NON_POOLING || env.DATABASE_URL;

if (!/^postgres(ql)?:\/\//.test(env.DATABASE_URL)) {
  throw new Error("DATABASE_URL must be a PostgreSQL connection string. See DEPLOYMENT.md.");
}
if ((env.JWT_SECRET || "").length < 32) {
  throw new Error("JWT_SECRET must be a random value of at least 32 characters. See DEPLOYMENT.md.");
}

for (const cmd of ["npx prisma generate", "npx prisma migrate deploy", "npx next build"]) {
  console.log(`\n> ${cmd}`);
  execSync(cmd, { stdio: "inherit", env });
}
