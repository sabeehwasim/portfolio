import { and, asc, eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { services, staff, staffServices } from "@/db/schema";
import { CATEGORIES } from "../data/studio";

export type BookableService = {
  id: number;
  name: string;
  category: string;
  description: string;
  durationMinutes: number;
  priceCents: number;
  /** The active stylists who do it, in their order. */
  staffIds: number[];
};

export type StaffMember = { id: number; name: string; title: string; colour: string; active: boolean };

/** The services a customer can book: not hidden and done by at least one active stylist, by category. */
export async function listBookableServices(db: Db, sandboxId: string): Promise<BookableService[]> {
  const [rows, links] = await Promise.all([
    db
      .select()
      .from(services)
      .where(and(eq(services.sandboxId, sandboxId), eq(services.hidden, false)))
      .orderBy(asc(services.position), asc(services.id)),
    db
      .select({ serviceId: staffServices.serviceId, staffId: staffServices.staffId })
      .from(staffServices)
      .innerJoin(staff, and(eq(staff.sandboxId, staffServices.sandboxId), eq(staff.id, staffServices.staffId)))
      .where(and(eq(staffServices.sandboxId, sandboxId), eq(staff.active, true)))
      .orderBy(asc(staff.position), asc(staff.id)),
  ]);
  const rank = (category: string) => {
    const index = CATEGORIES.indexOf(category as (typeof CATEGORIES)[number]);
    return index < 0 ? CATEGORIES.length : index;
  };
  return rows
    .map((row) => ({
      id: row.id,
      name: row.name,
      category: row.category,
      description: row.description,
      durationMinutes: row.durationMinutes,
      priceCents: row.priceCents,
      staffIds: links.filter((link) => link.serviceId === row.id).map((link) => link.staffId),
    }))
    .filter((service) => service.staffIds.length > 0)
    .sort((a, b) => rank(a.category) - rank(b.category));
}

/** Every stylist in the copy, active or not, in their order. */
export async function listStaff(db: Db, sandboxId: string): Promise<StaffMember[]> {
  return db
    .select({ id: staff.id, name: staff.name, title: staff.title, colour: staff.colour, active: staff.active })
    .from(staff)
    .where(eq(staff.sandboxId, sandboxId))
    .orderBy(asc(staff.position), asc(staff.id));
}
