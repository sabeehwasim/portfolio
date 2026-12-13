import { cookies } from "next/headers";
import { unstable_rethrow } from "next/navigation";
import { getDb } from "@/db/client";
import { sessionSecret, verifySandboxCookie } from "@/lib/signed-id";
import { runInCopy } from "./copies";
import { BUSY_MESSAGE } from "./copy";
import { appointmentIcs } from "./ics";
import { refInput } from "./inputs";
import { findAppointment } from "./queries/appointments";
import { BOOKING_COOKIE } from "./session";

const NO_STORE = { "Cache-Control": "no-store" };

/**
 * "Add to calendar": the booking as a calendar file to download. Without a live copy the browser goes back to the
 * start (or expired) card; an unknown reference is a 404; past the hourly limit (429), or when the database can't
 * be reached (503), it gets the busy message. Never cached: each copy is private and changes.
 */
export async function calendarFile(ref: string): Promise<Response> {
  // The cookie comes first: it makes the route dynamic, so nothing is prerendered at build time.
  const sandboxId = verifySandboxCookie((await cookies()).get(BOOKING_COOKIE)?.value, sessionSecret());
  if (!refInput.safeParse(ref).success) return notFound();
  if (!sandboxId) return toStart();
  const now = new Date();
  let result;
  try {
    const db = getDb();
    result = await runInCopy(db, { sandboxId, now, limit: "calendar" }, async (id) => {
      const appointment = await findAppointment(db, id, ref);
      return appointment ? { status: "found" as const, ics: appointmentIcs(appointment, now) } : { status: "missing" as const };
    });
  } catch (error) {
    unstable_rethrow(error);
    console.error("Booking demo: a calendar file's database call failed", error);
    return busy(503);
  }
  switch (result.status) {
    case "expired":
      return toStart();
    case "busy":
      return busy(429);
    case "missing":
      return notFound();
    default:
      return new Response(result.ics, {
        headers: {
          "Content-Type": "text/calendar; charset=utf-8",
          "Content-Disposition": `attachment; filename="fernlow-${ref}.ics"`,
          ...NO_STORE,
        },
      });
  }
}

function toStart(): Response {
  return new Response(null, { status: 303, headers: { Location: "/booking/demo", ...NO_STORE } });
}

function notFound(): Response {
  return new Response("That booking isn't in your demo copy.", {
    status: 404,
    headers: { "Content-Type": "text/plain; charset=utf-8", ...NO_STORE },
  });
}

function busy(status: 429 | 503): Response {
  return new Response(BUSY_MESSAGE, { status, headers: { "Content-Type": "text/plain; charset=utf-8", ...NO_STORE } });
}
