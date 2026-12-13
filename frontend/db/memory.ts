import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { type Db, MEMORY_DATABASE_URL } from "./client";
import * as schema from "./schema";

export { MEMORY_DATABASE_URL };

/**
 * A fresh in-memory Postgres (PGlite) with every migration applied. Unit tests use one per test
 * file; end-to-end runs use one inside the Next server. Both run from frontend/, so the
 * migrations folder is found from the working directory (bundled server code has no source path).
 */
export async function createMemoryDb(): Promise<{ client: PGlite; db: Db }> {
  // btree_gist backs the booking demo's rule against double bookings (migration 0004).
  const client = new PGlite({ extensions: { btree_gist } });
  const db = drizzle({ client, schema });
  await migrate(db, { migrationsFolder: path.join(process.cwd(), "db", "migrations") });
  return { client, db };
}

/**
 * Starts the server's in-memory database once per process (instrumentation.ts calls it before
 * the server takes requests). It lives on globalThis so every server bundle shares it.
 */
export function startMemoryDb(): Promise<void> {
  globalThis.__memoryDbStart ??= createMemoryDb().then(({ db }) => {
    globalThis.__memoryDb = db;
  });
  return globalThis.__memoryDbStart;
}
