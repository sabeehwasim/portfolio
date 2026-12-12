import { cookies } from "next/headers";
import { unstable_rethrow } from "next/navigation";
import { type Db, getDb } from "@/db/client";
import { runInCopy } from "./copies";
import { BUSY_MESSAGE } from "./copy";
import { csvFilename } from "./csv/write";
import { DEMO_COOKIE, sessionSecret, verifySandboxCookie } from "./session";

/**
 * A CSV download of the visitor's copy, for the export routes. Without a live copy the browser goes back to the
 * start (or expired) card; over the hourly export limit (429), or when the database can't be reached (503), it
 * gets the busy message. The page's "Export CSV" fetches this and shows those answers in place; the plain text is
 * for a link opened in a new tab. Never cached: each copy is private and changes.
 */
export async function csvDownload(
  kind: "orders" | "inventory",
  build: (db: Db, sandboxId: string, now: Date) => Promise<string>,
): Promise<Response> {
  // The cookie comes first: it makes the route dynamic, so nothing is prerendered at build time.
  const sandboxId = verifySandboxCookie((await cookies()).get(DEMO_COOKIE)?.value, sessionSecret());
  const now = new Date();
  let result;
  try {
    const db = getDb();
    result = await runInCopy(db, { sandboxId, now, limit: "export" }, async (id) => ({
      status: "ready" as const,
      csv: await build(db, id, now),
    }));
  } catch (error) {
    unstable_rethrow(error);
    console.error("Dashboard demo: an export's database call failed", error);
    return busy(503);
  }

  if (result.status === "expired") {
    return new Response(null, { status: 303, headers: { Location: "/dashboard/demo", "Cache-Control": "no-store" } });
  }
  if (result.status === "busy") return busy(429);
  return new Response(result.csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${csvFilename(kind, now)}"`,
      "Cache-Control": "no-store",
    },
  });
}

function busy(status: 429 | 503): Response {
  return new Response(BUSY_MESSAGE, {
    status,
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
  });
}
