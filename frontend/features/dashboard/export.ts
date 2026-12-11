import { cookies } from "next/headers";
import { type Db, getDb } from "@/db/client";
import { runInCopy } from "./copies";
import { BUSY_MESSAGE } from "./copy";
import { csvFilename } from "./csv/write";
import { DEMO_COOKIE, sessionSecret, verifySandboxCookie } from "./session";

/**
 * A CSV download of the visitor's copy, for the export routes. Without a live copy the browser goes back to the
 * start (or expired) card; over the hourly export limit it gets the busy message. Never cached: each copy is
 * private and changes.
 */
export async function csvDownload(
  kind: "orders" | "inventory",
  build: (db: Db, sandboxId: string, now: Date) => Promise<string>,
): Promise<Response> {
  // The cookie comes first: it makes the route dynamic, so nothing is prerendered at build time.
  const sandboxId = verifySandboxCookie((await cookies()).get(DEMO_COOKIE)?.value, sessionSecret());
  const db = getDb();
  const now = new Date();
  const result = await runInCopy(db, { sandboxId, now, limit: "export" }, async (id) => ({
    status: "ready" as const,
    csv: await build(db, id, now),
  }));

  if (result.status === "expired") {
    return new Response(null, { status: 303, headers: { Location: "/dashboard/demo", "Cache-Control": "no-store" } });
  }
  if (result.status === "busy") {
    return new Response(BUSY_MESSAGE, {
      status: 429,
      headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
    });
  }
  return new Response(result.csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${csvFilename(kind, now)}"`,
      "Cache-Control": "no-store",
    },
  });
}
