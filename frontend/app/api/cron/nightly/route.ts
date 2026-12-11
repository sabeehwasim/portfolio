import { getDb } from "@/db/client";
import { NIGHTLY_JOBS, isAuthorizedCron, runNightlyJobs } from "@/lib/nightly";

// Vercel Cron calls this once a day with `Authorization: Bearer $CRON_SECRET`.
// Reading the request header makes the handler run per request; Cache Components
// does not allow (or need) `export const dynamic`.
export async function GET(request: Request) {
  if (!isAuthorizedCron(request.headers.get("authorization"), process.env.CRON_SECRET)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  const results = await runNightlyJobs(getDb(), NIGHTLY_JOBS, new Date());
  return Response.json({ ok: results.every((r) => r.error === undefined), results });
}
