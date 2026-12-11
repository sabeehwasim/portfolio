/**
 * Runs once when a Next server starts, before it takes requests. End-to-end runs set
 * DATABASE_URL=memory:// and get a throwaway in-memory Postgres instead of Neon.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.DATABASE_URL !== "memory://") return;
  const { startMemoryDb } = await import("./db/memory");
  await startMemoryDb();
}
