import type { Db } from "@/db/client";
import { listServicesForSettings, listStaffForSettings, loadStudioHours } from "./queries/settings";
import { STAFF_COLOUR_NAMES } from "./staff-colours";
import { addDays, studioDate } from "./time";
import { CLOSURE_DAYS_AHEAD } from "./settings";
import type { StaffFormValues } from "./components/StaffForm";

/** The first and last dates a closure or day off can be added for. */
export function closureRange(now: Date): { today: string; last: string } {
  const today = studioDate(now);
  return { today, last: addDays(today, CLOSURE_DAYS_AHEAD) };
}

/** What the stylist form needs: every stylist, every service, and a new stylist's starting values. */
export async function loadStaffForms(db: Db, sandboxId: string, now: Date) {
  const [staff, services, studio] = await Promise.all([
    listStaffForSettings(db, sandboxId, now),
    listServicesForSettings(db, sandboxId),
    loadStudioHours(db, sandboxId, now),
  ]);
  const used = new Set(staff.map((member) => member.colour));
  const blank: StaffFormValues = {
    id: 0,
    name: "",
    title: "Stylist",
    colour: STAFF_COLOUR_NAMES.find((colour) => !used.has(colour)) ?? STAFF_COLOUR_NAMES[0],
    serviceIds: [],
    hours: studio.hours,
  };
  const choices = services.map((s) => ({ id: s.id, name: s.name, hidden: s.hidden }));
  return { staff, services: choices, blank };
}
