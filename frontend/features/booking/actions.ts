"use server";

import { refresh, revalidatePath } from "next/cache";
import { cookies, headers } from "next/headers";
import { redirect, unstable_rethrow } from "next/navigation";
import { z } from "zod";
import { type Db, getDb } from "@/db/client";
import { deploymentEnv } from "@/lib/env";
import { sessionSecret, signSandboxId, verifySandboxCookie } from "@/lib/signed-id";
import { type ActionResult, openCopy, resetCopy, runInCopy } from "./copies";
import {
  EMAILS_FULL_MESSAGE,
  FULL_MESSAGE,
  NOT_IN_COPY_MESSAGE,
  SAME_TIME_MESSAGE,
  TAKEN_MESSAGE,
  UNAVAILABLE_MESSAGE,
} from "./copy";
import {
  closureInput,
  customerInput,
  idInput,
  openingHoursInput,
  refInput,
  serviceInput,
  staffInput,
  startInput,
  whoInput,
} from "./inputs";
import { visitorKey } from "./limits";
import { bookAppointment, cancelAppointment, changeAppointment, markAppointment } from "./mutations";
import { BOOKING_COOKIE, bookingCookieOptions } from "./session";
import {
  addClosure,
  removeClosure,
  saveOpeningHours,
  saveService,
  saveStaff,
  SETTINGS_CAPS,
  setServiceHidden,
  setStaffActive,
} from "./settings";
import { formatShortDay } from "./time";

// Server actions are public POST endpoints: each one checks its input, the cookie, the limits and the storage
// itself, and a form that fails its checks never reaches the database.

/** What the start, expired and reset forms show: nothing yet, or the busy message. */
export type OpenState = { status: "idle" } | { status: "busy" };

/** Opens the visitor's live copy, or makes one, then shows the booking page. */
export async function openDemoAction(): Promise<OpenState> {
  return switchCopy(openCopy);
}

/** Swaps the visitor's copy for a fresh one, under the same hourly limit as opening. */
export async function resetDemoAction(): Promise<OpenState> {
  return switchCopy(resetCopy);
}

async function switchCopy(make: typeof openCopy): Promise<OpenState> {
  const jar = await cookies();
  const secret = sessionSecret();
  const options = {
    currentId: verifySandboxCookie(jar.get(BOOKING_COOKIE)?.value, secret),
    visitorKey: visitorKey(await headers(), secret),
    now: new Date(),
  };
  const result = await busyIfDatabaseFails(() => make(getDb(), options));
  if (result.status === "busy") return { status: "busy" };
  jar.set(BOOKING_COOKIE, signSandboxId(result.sandboxId, secret), bookingCookieOptions(deploymentEnv()));
  redirect("/booking/demo");
}

const text = (form: FormData, key: string, max = 1000) => {
  const value = form.get(key);
  return typeof value === "string" ? value.slice(0, max) : "";
};

/** What the details step keeps when a booking is refused, so nothing typed is lost. */
export type DetailsValues = { name: string; email: string; phone: string; note: string };

export type BookState =
  | { status: "idle" }
  | { status: "invalid"; message: string; field: keyof DetailsValues | null; values: DetailsValues }
  | { status: "taken" | "unavailable" | "full"; message: string; values: DetailsValues }
  | { status: "busy" }
  | { status: "expired" };

const slotInput = z.object({ serviceId: idInput, who: whoInput, startsAt: startInput });

/** Books the chosen service and time for the details typed, then shows the booking. */
export async function bookAction(_previous: BookState, form: FormData): Promise<BookState> {
  const values: DetailsValues = {
    name: text(form, "name"),
    email: text(form, "email"),
    phone: text(form, "phone"),
    note: text(form, "note"),
  };
  const slot = slotInput.safeParse({ serviceId: form.get("serviceId"), who: form.get("who"), startsAt: form.get("startsAt") });
  if (!slot.success) return { status: "invalid", message: "Choose a service and a time.", field: null, values };
  const customer = customerInput.safeParse(values);
  if (!customer.success) {
    const [issue] = customer.error.issues;
    return { status: "invalid", message: issue.message, field: issue.path[0] as keyof DetailsValues, values };
  }
  const result = await inCopy((db, sandboxId, now) =>
    bookAppointment(db, sandboxId, { ...slot.data, customer: customer.data }, now),
  );
  switch (result.status) {
    case "booked":
      emailSent();
      redirect(`/booking/demo/bookings/${result.ref}?new=1`);
    case "taken":
      return { status: "taken", message: TAKEN_MESSAGE, values };
    case "unavailable":
      return { status: "unavailable", message: UNAVAILABLE_MESSAGE, values };
    case "full":
      return { status: "full", message: result.limit === "bookings" ? FULL_MESSAGE : EMAILS_FULL_MESSAGE, values };
    default:
      return result;
  }
}

const moveInput = z.object({ ref: refInput, who: whoInput, startsAt: startInput });

/** The customer moves their booking to another time, from the booking page. */
export async function changeBookingAction(_previous: ActionResult | null, form: FormData): Promise<ActionResult> {
  return move(form, "customer", (ref) => `/booking/demo/bookings/${ref}?changed=1`);
}

/** The studio moves an appointment, from the staff calendar. */
export async function moveAppointmentAction(_previous: ActionResult | null, form: FormData): Promise<ActionResult> {
  return move(form, "studio", (ref) => `/booking/demo/calendar/${ref}?moved=1`);
}

async function move(form: FormData, by: "customer" | "studio", done: (ref: string) => string): Promise<ActionResult> {
  const input = moveInput.safeParse({ ref: form.get("ref"), who: form.get("who"), startsAt: form.get("startsAt") });
  if (!input.success) {
    const aboutRef = input.error.issues[0].path[0] === "ref";
    return { status: "invalid", message: aboutRef ? NOT_IN_COPY_MESSAGE : "Choose one of the times." };
  }
  const { ref, who, startsAt } = input.data;
  const result = await inCopy((db, sandboxId, now) => changeAppointment(db, sandboxId, ref, { startsAt, who }, by, now));
  switch (result.status) {
    case "changed":
      emailSent();
      redirect(done(ref));
    case "taken":
      refresh();
      return { status: "invalid", message: TAKEN_MESSAGE };
    case "unavailable":
      refresh();
      return { status: "invalid", message: UNAVAILABLE_MESSAGE };
    case "locked":
      refresh();
      return { status: "invalid", message: result.reason };
    case "missing":
      return { status: "invalid", message: NOT_IN_COPY_MESSAGE };
    case "same":
      return { status: "invalid", message: SAME_TIME_MESSAGE };
    case "full":
      return { status: "invalid", message: EMAILS_FULL_MESSAGE };
    default:
      return result;
  }
}

/** The customer cancels their booking, from the booking page. */
export async function cancelBookingAction(_previous: ActionResult | null, form: FormData): Promise<ActionResult> {
  return cancel(form, "customer");
}

/** The studio cancels an appointment, from the staff calendar. */
export async function cancelAppointmentAction(_previous: ActionResult | null, form: FormData): Promise<ActionResult> {
  return cancel(form, "studio");
}

async function cancel(form: FormData, by: "customer" | "studio"): Promise<ActionResult> {
  const ref = refInput.safeParse(form.get("ref"));
  if (!ref.success) return { status: "invalid", message: NOT_IN_COPY_MESSAGE };
  const result = await inCopy((db, sandboxId, now) => cancelAppointment(db, sandboxId, ref.data, by, now));
  switch (result.status) {
    case "cancelled":
      emailSent();
      if (by === "customer") redirect(`/booking/demo/bookings/${ref.data}?cancelled=1`);
      return { status: "ok", message: "Appointment cancelled. The customer was sent an email." };
    case "locked":
      refresh();
      return { status: "invalid", message: result.reason };
    case "missing":
      return { status: "invalid", message: NOT_IN_COPY_MESSAGE };
    case "full":
      return { status: "invalid", message: EMAILS_FULL_MESSAGE };
    default:
      return result;
  }
}

const MARKED = { done: "Marked done.", no_show: "Marked as a no-show.", booked: "Back to not marked." } as const;
const markInput = z.object({ ref: refInput, to: z.enum(["done", "no_show", "booked"]) });

/** Marks an appointment that has started as done or a no-show, or undoes that. */
export async function markAppointmentAction(_previous: ActionResult | null, form: FormData): Promise<ActionResult> {
  const input = markInput.safeParse({ ref: form.get("ref"), to: form.get("to") });
  if (!input.success) return { status: "invalid", message: "Choose an appointment and how it went." };
  const { ref, to } = input.data;
  const result = await inCopy((db, sandboxId, now) => markAppointment(db, sandboxId, ref, to, now));
  switch (result.status) {
    case "marked":
      refresh();
      return { status: "ok", message: MARKED[to] };
    case "locked":
      refresh();
      return { status: "invalid", message: result.reason };
    case "missing":
      return { status: "invalid", message: NOT_IN_COPY_MESSAGE };
    default:
      return result;
  }
}

/**
 * The first problem with a settings form, in words a visitor can act on, and the field it is in: a day of the week's
 * hours is "hours-{day}", anything else its own name.
 */
function firstIssue(error: z.ZodError): ActionResult {
  const issue = error.issues[0];
  const message = issue?.message ?? "Check the form and try again.";
  const day = issue?.path.find((key) => typeof key === "number");
  const name = issue?.path.find((key) => typeof key === "string");
  const field = day !== undefined ? `hours-${day}` : typeof name === "string" ? name : undefined;
  return field ? { status: "invalid", message, field } : { status: "invalid", message };
}

const optionalId = (form: FormData) => {
  const value = form.get("id");
  return value === null || value === "" ? undefined : value;
};

/** Adds a service, or saves one being edited (`id`). */
export async function saveServiceAction(_previous: ActionResult | null, form: FormData): Promise<ActionResult> {
  const id = idInput.optional().safeParse(optionalId(form));
  const input = serviceInput.safeParse({
    name: form.get("name"),
    category: form.get("category"),
    description: form.get("description") ?? "",
    durationMinutes: form.get("durationMinutes"),
    priceDollars: form.get("priceDollars"),
    staffIds: form.getAll("staffId"),
    hidden: form.get("hidden") ?? undefined,
  });
  if (!id.success) return { status: "invalid", message: "That service isn't in your demo copy." };
  if (!input.success) return firstIssue(input.error);
  const result = await inCopy((db, sandboxId) => saveService(db, sandboxId, input.data, id.data));
  if (result.status === "saved") {
    refresh();
    return { status: "ok", message: `Saved ${input.data.name}.` };
  }
  if (result.status === "full") {
    return { status: "invalid", message: `This demo copy can have up to ${SETTINGS_CAPS.services} services.` };
  }
  return result;
}

const flag = z.enum(["true", "false"]).transform((value) => value === "true");
const hiddenInput = z.object({ id: idInput, hidden: flag });
const activeInput = z.object({ id: idInput, active: flag });

/** Hides a service from customers, or shows it again. */
export async function setServiceHiddenAction(_previous: ActionResult | null, form: FormData): Promise<ActionResult> {
  const input = hiddenInput.safeParse({ id: form.get("id"), hidden: form.get("hidden") });
  if (!input.success) return { status: "invalid", message: "Choose a service." };
  const { id, hidden } = input.data;
  const result = await inCopy(async (db, sandboxId) => ({ found: await setServiceHidden(db, sandboxId, id, hidden) }));
  if ("found" in result) {
    if (!result.found) return { status: "invalid", message: "That service isn't in your demo copy." };
    refresh();
    return { status: "ok", message: hidden ? "Hidden from customers." : "Customers can book it again." };
  }
  return result;
}

/** A week from the hours fields: `{flag}-{day}` ticked means open or working, with its start and end. */
function weekOf(form: FormData, flag: string, starts: string, ends: string) {
  return Array.from({ length: 7 }, (_, day) =>
    form.get(`${flag}-${day}`) === "on" ? { starts: form.get(`${starts}-${day}`), ends: form.get(`${ends}-${day}`) } : null,
  );
}

/** Adds a stylist, or saves one being edited (`id`). */
export async function saveStaffAction(_previous: ActionResult | null, form: FormData): Promise<ActionResult> {
  const id = idInput.optional().safeParse(optionalId(form));
  const input = staffInput.safeParse({
    name: form.get("name"),
    title: form.get("title"),
    colour: form.get("colour"),
    serviceIds: form.getAll("serviceId"),
    hours: weekOf(form, "works", "starts", "ends"),
  });
  if (!id.success) return { status: "invalid", message: "That stylist isn't in your demo copy." };
  if (!input.success) return firstIssue(input.error);
  const result = await inCopy((db, sandboxId) => saveStaff(db, sandboxId, input.data, id.data));
  if (result.status === "saved") {
    refresh();
    return { status: "ok", message: `Saved ${input.data.name}.` };
  }
  if (result.status === "full") {
    return { status: "invalid", message: `This demo copy can have up to ${SETTINGS_CAPS.staff} stylists.` };
  }
  return result;
}

/** Makes a stylist active or inactive; inactive only without upcoming bookings. */
export async function setStaffActiveAction(_previous: ActionResult | null, form: FormData): Promise<ActionResult> {
  const input = activeInput.safeParse({ id: form.get("id"), active: form.get("active") });
  if (!input.success) return { status: "invalid", message: "Choose a stylist." };
  const { id, active } = input.data;
  const result = await inCopy((db, sandboxId, now) => setStaffActive(db, sandboxId, id, active, now));
  if (result.status === "saved") {
    refresh();
    return { status: "ok", message: active ? "Active again: customers can book them." : "Made inactive." };
  }
  if (result.status === "invalid" && result.message.startsWith("Move or cancel")) {
    return { ...result, link: { href: "/booking/demo/calendar", label: "Open the calendar" } };
  }
  return result;
}

/** Sets the studio's opening hours for each weekday. */
export async function saveOpeningHoursAction(_previous: ActionResult | null, form: FormData): Promise<ActionResult> {
  const input = openingHoursInput.safeParse(weekOf(form, "open", "opens", "closes"));
  if (!input.success) return firstIssue(input.error);
  const result = await inCopy(async (db, sandboxId) => {
    await saveOpeningHours(db, sandboxId, input.data);
    return { status: "saved" as const };
  });
  if (result.status === "saved") {
    refresh();
    return { status: "ok", message: "Opening hours saved." };
  }
  return result;
}

/** Closes the studio for a day, or (with `staffId`) gives a stylist a day off. */
export async function addClosureAction(_previous: ActionResult | null, form: FormData): Promise<ActionResult> {
  const staffId = form.get("staffId");
  const input = closureInput.safeParse({
    date: form.get("date"),
    staffId: staffId === null || staffId === "" ? null : staffId,
    reason: form.get("reason") ?? "",
  });
  if (!input.success) return firstIssue(input.error);
  const result = await inCopy((db, sandboxId, now) => addClosure(db, sandboxId, input.data, now));
  if (result.status === "added") {
    refresh();
    const day = formatShortDay(input.data.date);
    const what = input.data.staffId === null ? `Closed on ${day}.` : `Day off added for ${day}.`;
    const n = result.bookingsThatDay;
    if (n === 0) return { status: "ok", message: what };
    const still = n === 1 ? "1 booking that day still needs moving." : `${n} bookings that day still need moving.`;
    return {
      status: "ok",
      message: `${what} ${still}`,
      link: { href: `/booking/demo/calendar?date=${input.data.date}`, label: "See that day" },
    };
  }
  if (result.status === "full") {
    return { status: "invalid", message: `This demo copy can have up to ${SETTINGS_CAPS.closures} closures and days off.` };
  }
  return result;
}

/** Removes a closure or day off. */
export async function removeClosureAction(_previous: ActionResult | null, form: FormData): Promise<ActionResult> {
  const id = idInput.safeParse(form.get("id"));
  if (!id.success) return { status: "invalid", message: "Choose a date to remove." };
  const result = await inCopy(async (db, sandboxId) => ({ removed: await removeClosure(db, sandboxId, id.data) }));
  if ("removed" in result) {
    if (!result.removed) return { status: "invalid", message: "That date was already removed." };
    refresh();
    return { status: "ok", message: "Removed." };
  }
  return result;
}

/**
 * After a change that sent an email: redraws the whole demo, its layout included, so the bar's count of new emails
 * is right on the page the action goes to next.
 */
function emailSent() {
  revalidatePath("/booking/demo", "layout");
}

/**
 * Runs a change in the visitor's copy under the hourly change limit. Without a copy the answer is "expired" before
 * the database is asked.
 */
async function inCopy<T>(
  change: (db: Db, sandboxId: string, now: Date) => Promise<T>,
): Promise<T | { status: "busy" } | { status: "expired" }> {
  const sandboxId = verifySandboxCookie((await cookies()).get(BOOKING_COOKIE)?.value, sessionSecret());
  if (!sandboxId) return { status: "expired" };
  const now = new Date();
  return busyIfDatabaseFails(() => {
    const db = getDb();
    return runInCopy(db, { sandboxId, now, limit: "change" }, (id) => change(db, id, now));
  });
}

/**
 * Runs an action's database work. When the database can't be reached the visitor gets the busy message, as when a
 * limit says no, rather than an error page; the failure itself goes to the server log.
 */
async function busyIfDatabaseFails<T>(work: () => Promise<T>): Promise<T | { status: "busy" }> {
  try {
    return await work();
  } catch (error) {
    unstable_rethrow(error);
    console.error("Booking demo: a database call failed", error);
    return { status: "busy" };
  }
}
