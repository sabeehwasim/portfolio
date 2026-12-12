import { type Db, getDb } from "@/db/client";
import { NIGHTLY_JOBS, isAuthorizedCron, runNightlyJobs } from "@/lib/nightly";

// Vercel Cron calls this once a day with `Authorization: Bearer $CRON_SECRET`.
// Reading the request header makes the handler run per request; Cache Components
// does not allow (or need) `export const dynamic`.
export async function GET(request: Request) {
  if (!isAuthorizedCron(request.headers.get("authorization"), process.env.CRON_SECRET)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  let db: Db;
  try {
    db = getDb();
  } catch (error) {
    // Without a database there is nothing to clean up; say so plainly rather than with an error page.
    console.error("Nightly jobs: no database to run against", error);
    return Response.json({ error: "No database is configured" }, { status: 503 });
  }
  const results = await runNightlyJobs(db, NIGHTLY_JOBS, new Date());
  return Response.json({ ok: results.every((r) => r.error === undefined), results });
}
