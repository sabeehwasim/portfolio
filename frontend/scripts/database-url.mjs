/**
 * The database URL that `npm run db:migrate` applies migrations to, or a plain message when there is none:
 * drizzle-kit's own error for an empty URL doesn't say what is missing.
 * @param {Record<string, string | undefined>} env
 * @returns {string}
 */
export function requireDatabaseUrl(env) {
  const url = env.DATABASE_URL?.trim();
  if (!url) throw new Error("DATABASE_URL is not set. Run `vercel env pull frontend/.env.local` or set it.");
  return url;
}
