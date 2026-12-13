import type { Db } from "@/db/client";
import { type SearchParams, type Stylist, type TimeStep, timeStep } from "./book-flow";
import { startInput, whoInput } from "./inputs";
import { changeLock } from "./mutations";
import { type AppointmentView, findAppointment } from "./queries/appointments";
import { loadSchedule } from "./queries/schedule";
import { listStaff } from "./queries/services";
import type { ChangeParty } from "@/db/schema/booking";
import { customerWindow, freeTimes, staffWindow, type Who } from "./slots";
import { studioDate } from "./time";

export type ChangeFlow =
  | { status: "missing" }
  | { status: "locked"; booking: AppointmentView }
  | {
      status: "ready";
      booking: AppointmentView;
      stylists: Stylist[];
      who: Who;
      time: TimeStep;
      chosen: Date | null;
      taken: boolean;
    };

const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

/**
 * The customer's "Change time" or the studio's "Move" page for booking `ref`: its stylists (the active ones who do its
 * service), the time step in that party's window without the booking itself in the way, and a chosen time if the
 * address holds a free one.
 */
export async function loadChangeFlow(
  db: Db,
  sandboxId: string,
  ref: string,
  params: SearchParams,
  now: Date,
  by: ChangeParty = "customer",
): Promise<ChangeFlow> {
  const booking = await findAppointment(db, sandboxId, ref);
  if (!booking) return { status: "missing" };
  if (changeLock(booking, by, now)) return { status: "locked", booking };

  const window = by === "customer" ? customerWindow(now) : staffWindow(now);
  const [schedule, members] = await Promise.all([
    loadSchedule(db, sandboxId, window.firstDate, window.lastDate),
    listStaff(db, sandboxId),
  ]);
  const doers = new Set(
    schedule.staff.filter((s) => s.active && s.serviceIds.includes(booking.serviceId)).map((s) => s.id),
  );
  const stylists = members
    .filter((m) => doers.has(m.id))
    .map((m) => ({ id: m.id, name: m.name, title: m.title, colour: m.colour }));
  const asked = whoInput.safeParse(one(params.stylist));
  const who: Who =
    asked.success && (asked.data === "any" || doers.has(asked.data))
      ? asked.data
      : doers.has(booking.staffId)
        ? booking.staffId
        : "any";
  const service = { id: booking.serviceId, durationMinutes: booking.durationMinutes };

  const date = one(params.date);
  let requested = date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : null;
  const start = startInput.safeParse(one(params.start));
  let taken = false;
  if (start.success) {
    const day = studioDate(start.data);
    const free = freeTimes(schedule, service, day, who, window, booking.id).some(
      (t) => t.startsAt.getTime() === start.data.getTime(),
    );
    if (free) {
      const time = timeStep(schedule, service, who, window, day, booking.id);
      return { status: "ready", booking, stylists, who, time, chosen: start.data, taken: false };
    }
    taken = true;
    requested = day;
  }
  const time = timeStep(schedule, service, who, window, requested ?? studioDate(booking.startsAt), booking.id);
  return { status: "ready", booking, stylists, who, time, chosen: null, taken };
}
