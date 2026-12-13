import type { AppointmentStatus } from "@/db/schema/booking";
import { addDays, atStudioTime, studioDate, weekdayOf } from "./time";

/**
 * The slot engine: which times can be booked. One pure function decides it for the booking pages, the confirm
 * actions and the tests alike. The database still has the last word on double bookings (the `appointments_no_overlap`
 * constraint), which catches a time that went between showing it and confirming it.
 *
 * A time can be booked with a stylist when it starts on the quarter hour, inside the window, on a day the studio is
 * open and not closed, inside both the studio's hours and the stylist's shift that weekday, on a day the stylist isn't
 * off, for a service the stylist does while active, and without overlapping the stylist's other appointments that
 * aren't cancelled.
 */

/** A stretch of a day in minutes after midnight; `ends` is exclusive. */
export type Span = { starts: number; ends: number };

export type Schedule = {
  /** Index = weekday (0 = Monday); null when the studio is closed that weekday. */
  openingHours: (Span | null)[];
  staff: { id: number; active: boolean; serviceIds: number[]; hours: (Span | null)[] }[];
  /** A studio closure has no stylist; a stylist's day off has one. */
  closures: { date: string; staffId: number | null }[];
  appointments: { id: number; staffId: number; startsAt: Date; endsAt: Date; status: AppointmentStatus }[];
};

/** The times a booking may use: from `earliest`, on dates from `firstDate` (today) to `lastDate`, inclusive. */
export type Window = { earliest: Date; firstDate: string; lastDate: string };

export type Who = number | "any";

/** A time that can be booked, with the stylists free then in the order a booking would try them. */
export type FreeTime = { startsAt: Date; staffIds: number[] };

export type DayState = { date: string; state: "open" | "full" | "closed" | "off" | "outside"; free: number };

export type ServiceLength = { id: number; durationMinutes: number };

export const SLOT_MINUTES = 15;
export const CUSTOMER_NOTICE_MINUTES = 120;
export const CUSTOMER_DAYS_AHEAD = 28;
export const STAFF_DAYS_AHEAD = 60;

const MINUTE_MS = 60_000;

/** Customers book at least 2 hours ahead and up to 28 days ahead. */
export function customerWindow(now: Date): Window {
  const today = studioDate(now);
  return {
    earliest: new Date(now.getTime() + CUSTOMER_NOTICE_MINUTES * MINUTE_MS),
    firstDate: today,
    lastDate: addDays(today, CUSTOMER_DAYS_AHEAD),
  };
}

/** Staff can use any free time from now to 60 days ahead. */
export function staffWindow(now: Date): Window {
  const today = studioDate(now);
  return { earliest: now, firstDate: today, lastDate: addDays(today, STAFF_DAYS_AHEAD) };
}

function insideWindow(date: string, window: Window): boolean {
  return date >= window.firstDate && date <= window.lastDate;
}

/** Whether the studio is shut on `date`: a closed weekday or a closure. */
export function studioClosed(s: Schedule, date: string): boolean {
  return s.openingHours[weekdayOf(date)] == null || s.closures.some((c) => c.date === date && c.staffId === null);
}

/** Where the stylist works on `date` inside the studio's hours, or null when they don't. */
export function workingSpan(s: Schedule, staffId: number, date: string): Span | null {
  const weekday = weekdayOf(date);
  const open = s.openingHours[weekday];
  const shift = s.staff.find((member) => member.id === staffId)?.hours[weekday];
  if (!open || !shift || s.closures.some((c) => c.date === date && c.staffId === staffId)) return null;
  const span = { starts: Math.max(open.starts, shift.starts), ends: Math.min(open.ends, shift.ends) };
  return span.ends > span.starts ? span : null;
}

/** The stylists who could take the service, in id order. */
function candidates(s: Schedule, service: ServiceLength, who: Who): number[] {
  return s.staff
    .filter((member) => member.active && member.serviceIds.includes(service.id) && (who === "any" || member.id === who))
    .map((member) => member.id)
    .sort((a, b) => a - b);
}

/** The free starts for one stylist on one date, in milliseconds. */
function freeStarts(
  s: Schedule,
  service: ServiceLength,
  staffId: number,
  date: string,
  window: Window,
  ignoreAppointmentId?: number,
): number[] {
  const span = workingSpan(s, staffId, date);
  if (!span) return [];
  const busy = s.appointments.filter(
    (a) => a.staffId === staffId && a.status !== "cancelled" && a.id !== ignoreAppointmentId,
  );
  const length = service.durationMinutes * MINUTE_MS;
  const earliest = window.earliest.getTime();
  const starts: number[] = [];
  const first = Math.ceil(span.starts / SLOT_MINUTES) * SLOT_MINUTES;
  for (let minutes = first; minutes + service.durationMinutes <= span.ends; minutes += SLOT_MINUTES) {
    const start = atStudioTime(date, minutes).getTime();
    if (start < earliest) continue;
    const end = start + length;
    if (busy.some((a) => a.startsAt.getTime() < end && start < a.endsAt.getTime())) continue;
    starts.push(start);
  }
  return starts;
}

/** The times the service can be booked on `date` with the stylist, or with anyone who does it. */
export function freeTimes(
  s: Schedule,
  service: ServiceLength,
  date: string,
  who: Who,
  window: Window,
  ignoreAppointmentId?: number,
): FreeTime[] {
  if (!insideWindow(date, window) || studioClosed(s, date)) return [];
  const byStart = new Map<number, number[]>();
  for (const staffId of candidates(s, service, who)) {
    for (const start of freeStarts(s, service, staffId, date, window, ignoreAppointmentId)) {
      byStart.set(start, [...(byStart.get(start) ?? []), staffId]);
    }
  }
  const loads = dayLoads(s, date, ignoreAppointmentId);
  return [...byStart.entries()]
    .sort(([a], [b]) => a - b)
    .map(([start, staffIds]) => ({ startsAt: new Date(start), staffIds: orderByLoad(loads, staffIds) }));
}

/** Whether `startsAt` is one of the free times for that stylist. */
export function isFreeFor(
  s: Schedule,
  service: ServiceLength,
  startsAt: Date,
  staffId: number,
  window: Window,
  ignoreAppointmentId?: number,
): boolean {
  const time = startsAt.getTime();
  return freeTimes(s, service, studioDate(startsAt), staffId, window, ignoreAppointmentId).some(
    (free) => free.startsAt.getTime() === time,
  );
}

/** Each date's state and number of free times, for the day strip. */
export function dayStates(
  s: Schedule,
  service: ServiceLength,
  dates: string[],
  who: Who,
  window: Window,
  ignoreAppointmentId?: number,
): DayState[] {
  return dates.map((date) => {
    if (!insideWindow(date, window)) return { date, state: "outside", free: 0 };
    if (studioClosed(s, date)) return { date, state: "closed", free: 0 };
    if (who !== "any" && !workingSpan(s, who, date)) return { date, state: "off", free: 0 };
    const free = freeTimes(s, service, date, who, window, ignoreAppointmentId).length;
    return { date, state: free > 0 ? "open" : "full", free };
  });
}

/** The first date from `from` to the window's end with a free time, or null when there is none. */
export function firstOpenDate(
  s: Schedule,
  service: ServiceLength,
  who: Who,
  window: Window,
  from: string,
  ignoreAppointmentId?: number,
): string | null {
  for (let date = from < window.firstDate ? window.firstDate : from; date <= window.lastDate; date = addDays(date, 1)) {
    if (freeTimes(s, service, date, who, window, ignoreAppointmentId).length > 0) return date;
  }
  return null;
}

/** The order to offer a booking to free stylists: fewest appointments that day first, then the lower id. */
export function staffPreference(s: Schedule, date: string, staffIds: number[]): number[] {
  return orderByLoad(dayLoads(s, date), staffIds);
}

/** How many appointments that aren't cancelled each stylist has on `date`, leaving out one being moved. */
function dayLoads(s: Schedule, date: string, ignoreAppointmentId?: number): Map<number, number> {
  const from = atStudioTime(date, 0).getTime();
  const to = atStudioTime(addDays(date, 1), 0).getTime();
  const loads = new Map<number, number>();
  for (const a of s.appointments) {
    const start = a.startsAt.getTime();
    if (a.id === ignoreAppointmentId || a.status === "cancelled" || start < from || start >= to) continue;
    loads.set(a.staffId, (loads.get(a.staffId) ?? 0) + 1);
  }
  return loads;
}

function orderByLoad(loads: Map<number, number>, staffIds: number[]): number[] {
  return [...staffIds].sort((a, b) => (loads.get(a) ?? 0) - (loads.get(b) ?? 0) || a - b);
}
