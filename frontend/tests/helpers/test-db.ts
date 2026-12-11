import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import type { Db } from "@/db/client";
import * as schema from "@/db/schema";

const migrationsFolder = fileURLToPath(new URL("../../db/migrations", import.meta.url));

// Starting PGlite takes seconds, so each test file (its own worker) starts one database
// and every createTestDb() call empties it instead of starting another.
let shared: Promise<{ client: PGlite; db: Db }> | undefined;

async function start() {
  const client = new PGlite();
  const db = drizzle({ client, schema });
  await migrate(db, { migrationsFolder });
  return { client, db };
}

/** An in-memory Postgres with every migration applied and every table empty. */
export async function createTestDb(): Promise<Db> {
  shared ??= start();
  const { client, db } = await shared;
  const { rows } = await client.query<{ name: string }>(
    `select format('%I.%I', schemaname, tablename) as name from pg_tables
     where schemaname not in ('pg_catalog', 'information_schema', 'drizzle')`,
  );
  if (rows.length > 0) {
    await client.exec(`truncate ${rows.map((r) => r.name).join(", ")} restart identity cascade`);
  }
  return db;
}
