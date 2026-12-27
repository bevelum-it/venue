// Monthly restore practice: npm run verify:backup
// Backs up DIRECT_URL, restores it into a throwaway local database and compares every table.
// Only reads the real database. Needs the PostgreSQL programs (PG_BIN = their folder if not on PATH).
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { Prisma, PrismaClient } from "@prisma/client";

function run(program: string, args: string[], env: Record<string, string> = {}) {
  execFileSync(path.join(process.env.PG_BIN || "", program), args, {
    env: { ...process.env, ...env },
    stdio: ["ignore", "ignore", "inherit"],
  });
}

/** Connection details as variables, so the password never shows in the process list. */
function connection(databaseUrl: string) {
  const url = new URL(databaseUrl);
  return {
    PGHOST: url.hostname,
    PGPORT: url.port || "5432",
    PGUSER: decodeURIComponent(url.username),
    PGPASSWORD: decodeURIComponent(url.password),
    PGDATABASE: url.pathname.slice(1),
    PGSSLMODE: url.searchParams.get("sslmode") || "prefer",
  };
}

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = net.createServer().once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address() as net.AddressInfo;
      server.close(() => resolve(port));
    });
  });
}

async function countRows(db: Prisma.TransactionClient): Promise<Record<string, number>> {
  const tables = await db.$queryRaw<{ name: string }[]>`
    SELECT tablename::text AS name FROM pg_tables WHERE schemaname = 'public' ORDER BY 1`;
  const counts: Record<string, number> = {};
  for (const { name } of tables) {
    const [row] = await db.$queryRawUnsafe<{ n: number }[]>(`SELECT count(*)::int AS n FROM public."${name}"`);
    counts[name] = row.n;
  }
  return counts;
}

/** Counts and backs up the same frozen moment, so the check is exact while the site is in use. */
async function backUp(source: string, dump: string) {
  const db = new PrismaClient({ datasourceUrl: source });
  try {
    return await db.$transaction(
      async (tx) => {
        const [{ id }] = await tx.$queryRaw<{ id: string }[]>`SELECT pg_export_snapshot() AS id`;
        const counts = await countRows(tx);
        run(
          "pg_dump",
          ["--format=custom", "--schema=public", "--no-owner", "--no-acl", `--snapshot=${id}`, "-f", dump],
          connection(source)
        );
        return counts;
      },
      { isolationLevel: "RepeatableRead", timeout: 30 * 60_000 }
    );
  } finally {
    await db.$disconnect();
  }
}

async function restoreAndCount(dir: string, dump: string) {
  const data = path.join(dir, "data");
  const passwordFile = path.join(dir, "password");
  const password = crypto.randomBytes(16).toString("hex");
  const port = await freePort();
  const url = `postgresql://postgres:${password}@127.0.0.1:${port}/postgres`;

  fs.writeFileSync(passwordFile, password);
  run("initdb", ["-D", data, "-U", "postgres", "-A", "scram-sha-256", `--pwfile=${passwordFile}`, "-E", "UTF8", "--locale=C"]);
  run("pg_ctl", ["start", "-w", "-D", data, "-l", path.join(dir, "log"), "-o", `-p ${port} -c listen_addresses=127.0.0.1`]);
  const db = new PrismaClient({ datasourceUrl: url });
  try {
    run("pg_restore", ["-d", "postgres", "--clean", "--if-exists", "--no-owner", "--exit-on-error", dump], connection(url));
    return await countRows(db);
  } finally {
    await db.$disconnect();
    run("pg_ctl", ["stop", "-w", "-m", "fast", "-D", data]);
  }
}

async function main() {
  const source = process.env.DIRECT_URL;
  assert(source, "DIRECT_URL is not set.");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "venueflow-restore-"));
  try {
    const dump = path.join(dir, "backup.dump");
    const original = await backUp(source, dump);
    assert(Object.keys(original).length > 0, "The database has no tables.");
    const restored = await restoreAndCount(dir, dump);
    console.table(original);
    assert.deepEqual(restored, original);
    console.log("RESTORE WORKS: every table came back with the same number of rows.");
  } finally {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); // holds customer data
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
