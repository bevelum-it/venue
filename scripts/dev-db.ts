// Local PostgreSQL for development: npm run db:dev (keep it open, Ctrl+C stops it).
import EmbeddedPostgres from "embedded-postgres";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

// Outside the project on purpose: OneDrive/Dropbox syncing a live database corrupts it.
const databaseDir = path.join(process.env.LOCALAPPDATA || os.homedir(), "venueflow-postgres");

async function main() {
  const pg = new EmbeddedPostgres({
    databaseDir,
    port: 5433,
    user: "postgres",
    password: "postgres", // only reachable from this computer
    persistent: true,
    initdbFlags: ["--encoding=UTF8", "--locale=C"],
    onLog: () => {},
  });
  const isNew = !fs.existsSync(path.join(databaseDir, "PG_VERSION"));
  if (isNew) await pg.initialise();
  await pg.start();
  if (isNew) await pg.createDatabase("venueflow");
  console.log(`PostgreSQL is running on localhost:5433 (data: ${databaseDir})`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
