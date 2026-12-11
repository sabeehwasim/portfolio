import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import * as schema from "./schema";

/** Any Drizzle Postgres database with the site schema: Neon over HTTP in the app, PGlite in tests. */
export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

/** DATABASE_URL for end-to-end runs: an in-memory database inside the server (see db/memory.ts). */
export const MEMORY_DATABASE_URL = "memory://";

declare global {
  // Set by db/memory.ts. Kept on globalThis so every server bundle in the process reaches one database.
  var __memoryDb: Db | undefined;
  var __memoryDbStart: Promise<void> | undefined;
}

let db: Db | undefined;

/** The app's database. Created on first use, so pages that never touch it build and run without one. */
export function getDb(): Db {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  if (url === MEMORY_DATABASE_URL) {
    if (!globalThis.__memoryDb) throw new Error("The in-memory database is not running");
    return globalThis.__memoryDb;
  }
  db ??= drizzle({ client: neon(url), schema });
  return db;
}
