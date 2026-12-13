import Link from "next/link";
import type { StaffSettings } from "../queries/settings";
import { staffColour } from "../staff-colours";
import { weekSummary } from "../week";
import { panel, textLink } from "./styles";

/** A card per stylist: colour, name, title, services, their week in short, days off and upcoming bookings. */
export function StaffCards({ staff, serviceNames }: { staff: StaffSettings[]; serviceNames: Map<number, string> }) {
  return (
    <ul className="grid gap-4 md:grid-cols-2">
      {staff.map((member) => {
        const tone = staffColour(member.colour);
        const services = member.serviceIds.map((id) => serviceNames.get(id)).filter(Boolean);
        const rows: [string, string][] = [
          ["Services", services.length > 0 ? services.join(", ") : "None yet"],
          ["Week", weekSummary(member.hours)],
          ["Days off", member.daysOff.length === 0 ? "None coming up" : `${member.daysOff.length} coming up`],
          ["Upcoming bookings", String(member.upcoming)],
        ];
        return (
          <li key={member.id} className={`${panel} p-5`} style={{ borderLeft: `4px solid ${tone.solid}` }}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-[17px] font-bold">{member.name}</h3>
                <p className="text-fl-muted">
                  {member.title}
                  {!member.active && (
                    <span className="ml-2 rounded-full bg-fl-page px-2 py-0.5 text-[12px] font-bold text-fl-ink ring-1 ring-fl-line">
                      Inactive
                    </span>
                  )}
                </p>
              </div>
              <Link href={`/booking/demo/settings/staff/${member.id}`} aria-label={`Edit ${member.name}`} className={textLink}>
                Edit
              </Link>
            </div>
            <dl className="mt-4 space-y-2.5 text-[14px]">
              {rows.map(([label, value]) => (
                <div key={label}>
                  <dt className="text-[12px] font-semibold text-fl-muted">{label}</dt>
                  <dd className="font-medium">{value}</dd>
                </div>
              ))}
            </dl>
          </li>
        );
      })}
    </ul>
  );
}
