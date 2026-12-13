import type {
  appointments,
  closures,
  emails,
  openingHours,
  services,
  staff,
  staffHours,
  staffServices,
} from "@/db/schema/booking";
import { mulberry32 } from "@/lib/random";
import { FIRST_NAMES, LAST_NAMES, NOTES, OPENING_HOURS, SERVICES, STAFF } from "./data/studio";
import { emailDetails, emailSubject } from "./emails/details";
import { customerWindow, firstOpenDate, type Schedule, studioClosed, workingSpan } from "./slots";
import { addDays, atStudioTime, studioDate, weekdayOf } from "./time";

type Row<T extends { $inferSelect: object }> = Omit<T["$inferSelect"], "sandboxId">;

export type GeneratedStudio = {
  services: Row<typeof services>[];
  staff: Row<typeof staff>[];
  staffServices: Row<typeof staffServices>[];
  openingHours: Row<typeof openingHours>[];
  staffHours: Row<typeof staffHours>[];
  closures: Row<typeof closures>[];
  appointments: Row<typeof appointments>[];
  emails: Row<typeof emails>[];
};

/** Every copy draws from this one random stream, so two copies made at the same moment are identical. */
const FERNLOW_SEED = 0x46e7_10;

const MINUTE_MS = 60_000;
const DAY_MS = 86_400_000;
const PAST_DAYS = 14;
const FUTURE_DAYS = 21;
const CANCEL_RATE = 0.06;
const NO_SHOW_RATE = 0.05;
const NOTE_RATE = 0.15;
const EMAILED = 8;
const REF_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** Six characters without look-alikes (no 0, O, 1 or I). */
export function newRef(random: () => number): string {
  let ref = "";
  for (let i = 0; i < 6; i++) ref += REF_ALPHABET[Math.floor(random() * REF_ALPHABET.length)];
  return ref;
}

/**
 * How booked each day is, by days from today: the past and today about 70%, the next 3 days 60%, the rest of the
 * week 45%, the week after 25%, the third week 10%.
 */
function occupancy(offset: number): number {
  if (offset <= 0) return 0.7;
  if (offset <= 3) return 0.6;
  if (offset <= 7) return 0.45;
  if (offset <= 14) return 0.25;
  return 0.1;
}

/**
 * The chance of placing an appointment at each step through a shift that gives about `share` of the time booked:
 * each step either books a service (about 55 minutes on average) or leaves a gap (30 minutes on average).
 */
function placeChance(share: number): number {
  return (share * 30) / (55 - 25 * share);
}

type Draft = {
  date: string;
  staffId: number;
  serviceId: number;
  starts: number;
  cancelled: boolean;
  startsAt: Date;
  endsAt: Date;
};

const length = (serviceId: number) => SERVICES[serviceId - 1].durationMinutes;
const startOf = (d: Draft) => d.startsAt;
const endOf = (d: Draft) => d.endsAt;

function draft(date: string, staffId: number, serviceId: number, starts: number, cancelled: boolean): Draft {
  const startsAt = atStudioTime(date, starts);
  const endsAt = new Date(startsAt.getTime() + length(serviceId) * MINUTE_MS);
  return { date, staffId, serviceId, starts, cancelled, startsAt, endsAt };
}

/**
 * A fresh Fernlow for one visitor: the studio's fixed services, stylists and hours, and five weeks of appointments
 * dated around `now`, so the calendar always looks current. Deterministic for a given `now`, and checked by tests to
 * meet the design's guarantees (spec §3).
 */
export function generateStudio(now: Date): GeneratedStudio {
  const random = mulberry32(FERNLOW_SEED);
  const today = studioDate(now);
  const pick = <T>(list: readonly T[]) => list[Math.floor(random() * list.length)];

  const base: GeneratedStudio = {
    services: SERVICES.map((s, i) => ({
      id: i + 1,
      name: s.name,
      category: s.category,
      description: s.description,
      durationMinutes: s.durationMinutes,
      priceCents: s.priceCents,
      hidden: false,
      position: i + 1,
    })),
    staff: STAFF.map((m, i) => ({ id: i + 1, name: m.name, title: m.title, colour: m.colour, active: true, position: i + 1 })),
    staffServices: STAFF.flatMap((m, i) => m.services.map((serviceId) => ({ staffId: i + 1, serviceId }))),
    openingHours: OPENING_HOURS.map((o, weekday) => ({ weekday, opens: o.opens, closes: o.closes })),
    staffHours: STAFF.flatMap((m, i) =>
      m.hours.flatMap((span, weekday) => (span ? [{ staffId: i + 1, weekday, starts: span.starts, ends: span.ends }] : [])),
    ),
    closures: [
      { id: 1, date: addDays(today, 9), staffId: 2, reason: "Training day" },
      { id: 2, date: addDays(today, 16), staffId: null, reason: "Staff training" },
    ],
    appointments: [],
    emails: [],
  };

  const drafts: Draft[] = [];
  const schedule = (): Schedule => ({
    ...studioSchedule(base),
    appointments: drafts.map((d, i) => ({
      id: i + 1,
      staffId: d.staffId,
      startsAt: startOf(d),
      endsAt: endOf(d),
      status: d.cancelled ? "cancelled" : "booked",
    })),
  });
  const empty = studioSchedule(base);

  // Walk each working stylist's day, booking services or leaving gaps. The studio's closed day stays empty.
  for (let offset = -PAST_DAYS; offset <= FUTURE_DAYS; offset++) {
    const date = addDays(today, offset);
    if (studioClosed(empty, date)) continue;
    const chance = placeChance(occupancy(offset));
    for (const member of base.staff) {
      const span = workingSpan(empty, member.id, date);
      if (!span) continue;
      const offered = STAFF[member.id - 1].services;
      let position = span.starts;
      while (position < span.ends) {
        if (random() < chance) {
          const fits = offered.filter((id) => position + length(id) <= span.ends);
          if (fits.length === 0) break;
          const serviceId = weightedPick(random, fits);
          drafts.push(draft(date, member.id, serviceId, position, random() < CANCEL_RATE));
          position += length(serviceId);
        } else {
          position += 15 * (1 + Math.floor(random() * 3));
        }
      }
    }
  }

  fillToday(drafts, schedule, empty, now);
  makeRoomForEveryService(base, drafts, schedule, now);

  // Appointments, in time order.
  drafts.sort((a, b) => startOf(a).getTime() - startOf(b).getTime() || a.staffId - b.staffId);
  const refs = new Set<string>();
  const rows = drafts.map((d, i): Row<typeof appointments> => {
    const service = base.services[d.serviceId - 1];
    const startsAt = startOf(d);
    const endsAt = endOf(d);
    const first = pick(FIRST_NAMES);
    const last = pick(LAST_NAMES);
    let ref = newRef(random);
    while (refs.has(ref)) ref = newRef(random);
    refs.add(ref);
    const lead = startsAt <= now ? DAY_MS * (1 + random() * 13) : 0;
    const bookedMs =
      startsAt <= now
        ? startsAt.getTime() - lead
        : now.getTime() - MINUTE_MS - random() * Math.min(10 * DAY_MS, now.getTime());
    // At least a minute before the copy is made, so no generated email counts as one the visitor's actions sent.
    const bookedAt = new Date(Math.floor(bookedMs / MINUTE_MS) * MINUTE_MS);
    const note = random() < NOTE_RATE ? pick(NOTES) : null;
    const noShow = random() < NO_SHOW_RATE;
    const cancelledBy = random() < 0.8 ? "customer" : "studio";
    const cancelSpan = Math.min(startsAt.getTime(), now.getTime()) - bookedAt.getTime();
    const cancelledAt = new Date(bookedAt.getTime() + Math.floor((random() * cancelSpan) / MINUTE_MS) * MINUTE_MS);
    let status: Row<typeof appointments>["status"] = "booked";
    if (d.cancelled) status = "cancelled";
    else if (d.date < today) status = noShow ? "no_show" : "done";
    else if (endsAt <= now) status = "done";
    return {
      id: i + 1,
      ref,
      serviceId: d.serviceId,
      staffId: d.staffId,
      startsAt,
      endsAt,
      status,
      priceCents: service.priceCents,
      serviceName: service.name,
      customerName: `${first} ${last}`,
      customerEmail: `${first}.${last}@example.com`.toLowerCase().replace(/[^a-z.@]/g, ""),
      customerPhone: null,
      note,
      bookedAt,
      changedAt: null,
      changedBy: null,
      cancelledAt: d.cancelled ? cancelledAt : null,
      cancelledBy: d.cancelled ? cancelledBy : null,
    };
  });

  // The latest appointment to end today stays unmarked, so the calendar has something to mark.
  const latest = rows
    .filter((a) => a.status === "done" && studioDate(a.startsAt) === today)
    .sort((a, b) => b.endsAt.getTime() - a.endsAt.getTime() || b.id - a.id)[0];
  if (latest) latest.status = "booked";

  const staffName = (id: number) => base.staff[id - 1].name;
  const emailed = rows
    .filter((a) => a.status !== "cancelled" && a.startsAt > now)
    .sort((a, b) => b.bookedAt.getTime() - a.bookedAt.getTime() || b.id - a.id)
    .slice(0, EMAILED)
    .reverse();
  return {
    ...base,
    appointments: rows,
    emails: emailed.map((a, i) => ({
      id: i + 1,
      appointmentId: a.id,
      kind: "confirmed" as const,
      toName: a.customerName,
      toEmail: a.customerEmail,
      subject: emailSubject("confirmed"),
      sentAt: a.bookedAt,
      details: emailDetails({ ...a, staffName: staffName(a.staffId) }),
    })),
  };
}

function weightedPick(random: () => number, serviceIds: number[]): number {
  const total = serviceIds.reduce((sum, id) => sum + SERVICES[id - 1].weight, 0);
  let roll = random() * total;
  for (const id of serviceIds) {
    roll -= SERVICES[id - 1].weight;
    if (roll < 0) return id;
  }
  return serviceIds[serviceIds.length - 1];
}

/**
 * Every service must be bookable in the next 3 days. For a service with no free time, clear the stretch that needs
 * the fewest removals for the first stylist who does it, on the first of the next 3 days they work.
 */
function makeRoomForEveryService(
  base: GeneratedStudio,
  drafts: Draft[],
  schedule: () => Schedule,
  now: Date,
): void {
  const today = studioDate(now);
  const window = { ...customerWindow(now), lastDate: addDays(today, 3) };
  for (const service of base.services) {
    if (firstOpenDate(schedule(), service, "any", window, today)) continue;
    const empty = studioSchedule(base);
    const offering = base.staffServices.filter((l) => l.serviceId === service.id).map((l) => l.staffId);
    let best: { date: string; staffId: number; starts: number; clash: Draft[] } | null = null;
    for (let offset = 1; offset <= 3 && !best; offset++) {
      const date = addDays(today, offset);
      for (const staffId of offering) {
        const span = workingSpan(empty, staffId, date);
        if (!span) continue;
        for (let starts = span.starts; starts + service.durationMinutes <= span.ends; starts += 15) {
          const from = atStudioTime(date, starts);
          if (from < window.earliest) continue;
          const to = new Date(from.getTime() + service.durationMinutes * MINUTE_MS);
          const clash = drafts.filter(
            (d) => d.staffId === staffId && !d.cancelled && startOf(d) < to && from < endOf(d),
          );
          if (!best || clash.length < best.clash.length) best = { date, staffId, starts, clash };
        }
      }
    }
    if (!best) continue;
    for (const draft of best.clash) drafts.splice(drafts.indexOf(draft), 1);
  }
}

/**
 * Today must have at least 6 appointments, and one still to come while the studio has more than 2 hours left open.
 * Both are filled, if needed, with the shortest service a working stylist does, in the earliest free time.
 */
function fillToday(drafts: Draft[], schedule: () => Schedule, empty: Schedule, now: Date): void {
  const today = studioDate(now);
  const todays = () => drafts.filter((d) => d.date === today && !d.cancelled);
  const add = (after: Date) => {
    for (const member of STAFF.map((_, i) => i + 1)) {
      const span = workingSpan(empty, member, today);
      if (!span) continue;
      const serviceId = [...STAFF[member - 1].services].sort((a, b) => length(a) - length(b))[0];
      const busy = schedule().appointments.filter((a) => a.staffId === member && a.status !== "cancelled");
      for (let starts = span.starts; starts + length(serviceId) <= span.ends; starts += 15) {
        const from = atStudioTime(today, starts);
        const to = new Date(from.getTime() + length(serviceId) * MINUTE_MS);
        if (from <= after || busy.some((a) => a.startsAt < to && from < a.endsAt)) continue;
        drafts.push(draft(today, member, serviceId, starts, false));
        return true;
      }
    }
    return false;
  };
  const dayStart = new Date(0);
  while (todays().length < 6 && add(dayStart)) {
    // Keeps adding until the day has six.
  }
  const close = empty.openingHours[weekdayOf(today)];
  const closing = close ? atStudioTime(today, close.ends) : now;
  const upcoming = todays().some((d) => startOf(d) > now);
  if (!upcoming && closing.getTime() - now.getTime() > 2 * 3_600_000) add(now);
}

/** The generated studio as the slot engine reads it. */
export function studioSchedule(
  g: Pick<GeneratedStudio, "openingHours" | "staff" | "staffServices" | "staffHours" | "closures"> &
    Partial<Pick<GeneratedStudio, "appointments">>,
): Schedule {
  const openingHoursByDay = Array.from({ length: 7 }, (_, weekday) => {
    const row = g.openingHours.find((o) => o.weekday === weekday);
    return row && row.opens !== null && row.closes !== null ? { starts: row.opens, ends: row.closes } : null;
  });
  return {
    openingHours: openingHoursByDay,
    staff: g.staff.map((member) => ({
      id: member.id,
      active: member.active,
      serviceIds: g.staffServices.filter((l) => l.staffId === member.id).map((l) => l.serviceId),
      hours: Array.from({ length: 7 }, (_, weekday) => {
        const row = g.staffHours.find((s) => s.staffId === member.id && s.weekday === weekday);
        return row ? { starts: row.starts, ends: row.ends } : null;
      }),
    })),
    closures: g.closures.map((c) => ({ date: c.date, staffId: c.staffId })),
    appointments: (g.appointments ?? []).map((a) => ({
      id: a.id,
      staffId: a.staffId,
      startsAt: a.startsAt,
      endsAt: a.endsAt,
      status: a.status,
    })),
  };
}
