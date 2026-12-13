import type { Db } from "@/db/client";
import { idInput, startInput, whoInput } from "./inputs";
import { loadSchedule } from "./queries/schedule";
import { type BookableService, listBookableServices, listStaff } from "./queries/services";
import { loadStudioHours } from "./queries/settings";
import {
  customerWindow,
  type DayState,
  dayStates,
  type FreeTime,
  freeTimes,
  type Schedule,
  type ServiceLength,
  type Span,
  type Who,
  type Window,
} from "./slots";
import { findTime } from "./mutations";
import { addDays, daysBetween, isRealDate, studioDate } from "./time";

/**
 * The customer's four booking steps live in the address (`service`, `stylist`, `date`, `start`), so Back, Refresh
 * and shared links work. Anything missing or not valid any more falls back to the furthest step still valid.
 */

export type SearchParams = Record<string, string | string[] | undefined>;
export type Stylist = { id: number; name: string; title: string; colour: string };

/** The time step: the seven days shown, the chosen day and its free times, and the weeks either side. */
export type TimeStep = {
  days: DayState[];
  date: string;
  times: FreeTime[];
  /** The day to open in the week before or after, or null at the window's ends. */
  earlier: string | null;
  later: string | null;
};

export type BookFlow =
  | { step: 1; services: BookableService[]; hours: (Span | null)[] }
  | { step: 2; service: BookableService; stylists: Stylist[] }
  | {
      step: 3;
      service: BookableService;
      who: Who;
      stylist: Stylist | null;
      time: TimeStep;
      /** Why the time in the address can't be had: someone booked it meanwhile, or it can't be booked at all now. */
      gone: Gone;
    }
  | { step: 4; service: BookableService; who: Who; stylist: Stylist | null; startsAt: Date };

export type Gone = "taken" | "unavailable" | null;

const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);
/** The address's date, when it is one that exists. */
export const dateParam = (value: string | string[] | undefined) => {
  const date = one(value);
  return isRealDate(date) ? date : null;
};

/** The address of a step: `/booking/demo` with the choices made so far. */
export function bookHref({
  service,
  stylist,
  date,
  start,
}: {
  service?: number;
  stylist?: Who;
  date?: string;
  start?: Date;
}): string {
  const params = new URLSearchParams();
  if (service !== undefined) params.set("service", String(service));
  if (stylist !== undefined) params.set("stylist", String(stylist));
  if (date) params.set("date", date);
  if (start) params.set("start", start.toISOString());
  const query = params.toString();
  return query ? `/booking/demo?${query}` : "/booking/demo";
}

/**
 * The time step for a service and stylist inside `window`: the requested day if it is in the window, else the first
 * day with a free time. Weeks start on the window's first day (today), so "Earlier" and "Later" move seven days and
 * open the first day in that week with a free time.
 */
export function timeStep(
  s: Schedule,
  service: ServiceLength,
  who: Who,
  window: Window,
  requested: string | null,
  ignoreAppointmentId?: number,
): TimeStep {
  const all: string[] = [];
  for (let date = window.firstDate; date <= window.lastDate; date = addDays(date, 1)) all.push(date);
  const states = dayStates(s, service, all, who, window, ignoreAppointmentId);
  const isOpen = (day: DayState) => day.state === "open";
  const inWindow = requested !== null && requested >= window.firstDate && requested <= window.lastDate;
  const date = inWindow ? requested : (states.find(isOpen)?.date ?? window.firstDate);
  const weekStart = addDays(window.firstDate, Math.floor(daysBetween(window.firstDate, date) / 7) * 7);
  const week = (from: string) => Array.from({ length: 7 }, (_, i) => addDays(from, i));
  const firstOpenIn = (from: string) => {
    const dates = week(from);
    return states.find((day) => dates.includes(day.date) && isOpen(day))?.date ?? from;
  };
  const next = addDays(weekStart, 7);
  return {
    days: week(weekStart).map((day) => states.find((state) => state.date === day) ?? { date: day, state: "outside", free: 0 }),
    date,
    times: freeTimes(s, service, date, who, window, ignoreAppointmentId),
    earlier: weekStart > window.firstDate ? firstOpenIn(addDays(weekStart, -7)) : null,
    later: next <= window.lastDate ? firstOpenIn(next) : null,
  };
}

/** Works out which step the address is at, with what that step shows. */
export async function loadBookFlow(db: Db, sandboxId: string, params: SearchParams, now: Date): Promise<BookFlow> {
  const services = await listBookableServices(db, sandboxId);
  const serviceId = idInput.safeParse(one(params.service));
  const service = serviceId.success ? services.find((s) => s.id === serviceId.data) : undefined;
  if (!service) return { step: 1, services, hours: (await loadStudioHours(db, sandboxId, now)).hours };

  const members = await listStaff(db, sandboxId);
  const stylists = service.staffIds.flatMap((id) => {
    const member = members.find((m) => m.id === id);
    return member ? [{ id: member.id, name: member.name, title: member.title, colour: member.colour }] : [];
  });
  const who = whoInput.safeParse(one(params.stylist));
  if (!who.success || (who.data !== "any" && !service.staffIds.includes(who.data))) {
    return { step: 2, service, stylists };
  }
  const chosen = who.data;
  const stylist = chosen === "any" ? null : (stylists.find((s) => s.id === chosen) ?? null);
  const window = customerWindow(now);
  const schedule = await loadSchedule(db, sandboxId, window.firstDate, window.lastDate);

  let requested = dateParam(params.date);
  const start = startInput.safeParse(one(params.start));
  let gone: Gone = null;
  if (start.success) {
    const verdict = findTime(schedule, service, start.data, chosen, window);
    if (verdict.status === "free") return { step: 4, service, who: chosen, stylist, startsAt: start.data };
    // Someone booked it meanwhile, or it can't be had now (past the 2-hour notice, closed): show that day again.
    gone = verdict.status;
    requested = studioDate(start.data);
  }
  return { step: 3, service, who: chosen, stylist, time: timeStep(schedule, service, chosen, window, requested), gone };
}
