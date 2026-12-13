import Link from "next/link";
import type { Stylist } from "../book-flow";
import type { Who } from "../slots";
import { staffColour } from "../staff-colours";

/** Step 2: "Anyone available" first, then each active stylist who does the service. */
export function StylistList({ stylists, hrefFor }: { stylists: Stylist[]; hrefFor: (who: Who) => string }) {
  const row = "flex items-center gap-4 px-4 py-3.5 hover:bg-fl-fern-soft/60";
  return (
    <ul className="divide-y divide-fl-line overflow-hidden rounded-xl border border-fl-line bg-fl-surface">
      <li>
        <Link href={hrefFor("any")} className={row}>
          <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-full bg-fl-fern-soft text-fl-fern">
            <svg viewBox="0 0 20 20" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.6">
              <circle cx="7.5" cy="7" r="2.75" />
              <circle cx="13.5" cy="8" r="2.25" />
              <path d="M2.75 16c.5-2.75 2.4-4.25 4.75-4.25S11.75 13.25 12.25 16M12 12.4c.5-.3 1-.4 1.5-.4 1.9 0 3.4 1.2 3.75 3.5" />
            </svg>
          </span>
          <span>
            <span className="block font-semibold">Anyone available</span>
            <span className="block text-[13px] text-fl-muted">The most free times</span>
          </span>
        </Link>
      </li>
      {stylists.map((stylist) => (
        <li key={stylist.id}>
          <Link href={hrefFor(stylist.id)} className={row}>
            <Initials name={stylist.name} colour={stylist.colour} />
            <span>
              <span className="block font-semibold">{stylist.name}</span>
              <span className="block text-[13px] text-fl-muted">{stylist.title}</span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** A stylist's initials on their calendar tint, edged in their colour. */
export function Initials({ name, colour, size = "size-10" }: { name: string; colour: string; size?: string }) {
  const tone = staffColour(colour);
  const initials = name
    .split(/\s+/)
    .map((part) => part[0])
    .slice(0, 2)
    .join("");
  return (
    <span
      aria-hidden="true"
      className={`grid ${size} shrink-0 place-items-center rounded-full text-[13px] font-bold text-fl-ink`}
      style={{ background: tone.tint, boxShadow: `inset 0 0 0 2px ${tone.solid}` }}
    >
      {initials}
    </span>
  );
}
