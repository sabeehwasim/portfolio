import Link from "next/link";

const STEPS = ["Service", "Stylist", "Time", "Details"] as const;

/**
 * The four booking steps as a numbered sequence. Steps already done link back to themselves and show a tick; the
 * current one carries `aria-current="step"` and a filled number.
 */
export function Steps({ current, hrefs }: { current: 1 | 2 | 3 | 4; hrefs: (string | null)[] }) {
  return (
    <ol aria-label="Booking steps" className="flex flex-wrap gap-x-1 gap-y-2 sm:gap-x-2">
      {STEPS.map((label, index) => {
        const step = index + 1;
        const done = step < current;
        const href = done ? hrefs[index] : null;
        const mark = (
          <span
            aria-hidden="true"
            className={`grid size-6 shrink-0 place-items-center rounded-full text-[12px] font-bold ${
              step === current
                ? "bg-fl-fern text-white"
                : done
                  ? "bg-fl-fern-soft text-fl-fern"
                  : "bg-fl-surface text-fl-muted ring-1 ring-fl-line"
            }`}
          >
            {done ? (
              <svg viewBox="0 0 12 12" className="size-3" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="m2.5 6.25 2.25 2.25 4.75-5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            ) : (
              step
            )}
          </span>
        );
        const text = <span className={step === current ? "font-bold text-fl-ink" : "font-medium"}>{label}</span>;
        return (
          <li key={label} aria-current={step === current ? "step" : undefined} className="flex items-center">
            {href ? (
              <Link href={href} className="flex items-center gap-2 rounded-full py-1 pr-3 pl-1 text-fl-muted hover:text-fl-ink">
                {mark}
                {text}
              </Link>
            ) : (
              <span className={`flex items-center gap-2 py-1 pr-3 pl-1 ${step === current ? "" : "text-fl-muted"}`}>
                {mark}
                {text}
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
}
