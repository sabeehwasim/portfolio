import type { PGlite } from "@electric-sql/pglite";
import type { Db } from "@/db/client";
import { createMemoryDb } from "@/db/memory";

// Starting PGlite takes seconds, so each test file (its own worker) starts one database
// and every createTestDb() call empties it instead of starting another.
let shared: Promise<{ client: PGlite; db: Db }> | undefined;

/** An in-memory Postgres with every migration applied and every table empty. */
export async function createTestDb(): Promise<Db> {
  shared ??= createMemoryDb();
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
