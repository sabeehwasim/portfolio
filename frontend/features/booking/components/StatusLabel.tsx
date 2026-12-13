import { type ShownStatus, STATUS_WORDS } from "../calendar-layout";

const ICONS: Record<ShownStatus, string> = {
  booked: "M4 6.5h8M4 9.5h5M3 2.5h10a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1Z",
  in_progress: "M8 4.5V8l2.5 1.5M14 8A6 6 0 1 1 2 8a6 6 0 0 1 12 0Z",
  not_marked: "M8 2a6 6 0 1 1 0 12A6 6 0 0 1 8 2Zm0 3.5v3M8 10.75v.25",
  done: "m3.5 8.25 3 3 6-6.5",
  no_show: "m4 4 8 8M12 4l-8 8",
  cancelled: "M3 8h10",
};

/** A status's icon alone, for a space too small for the word; whatever holds it must name the status. */
export function StatusIcon({ status }: { status: ShownStatus }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 16 16"
      className="size-3.5 shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={ICONS[status]} />
    </svg>
  );
}

/** A status as a word with an icon, so it never rests on colour alone. */
export function StatusLabel({ status, className = "" }: { status: ShownStatus; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-1 ${className}`}>
      <StatusIcon status={status} />
      {STATUS_WORDS[status]}
    </span>
  );
}
