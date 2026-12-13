"use client";

import { useState } from "react";
import type { Span } from "../slots";
import { formatClock, weekdayName } from "../time";
import type { FormProblem } from "./ActionForm";
import { field } from "./styles";

/** Every quarter hour from 6:00 AM to 10:00 PM, in minutes after midnight. */
const TIMES = Array.from({ length: (22 * 60 - 6 * 60) / 15 + 1 }, (_, i) => 6 * 60 + i * 15);
const DEFAULT_SPAN: Span = { starts: 9 * 60, ends: 17 * 60 };

const KINDS = {
  studio: { flag: "open", starts: "opens", ends: "closes", on: "Open", off: "Closed", from: "Opens", to: "Closes" },
  stylist: { flag: "works", starts: "starts", ends: "ends", on: "Works", off: "Off", from: "Starts", to: "Ends" },
} as const;

/** The week as sent before a refusal, so the editor shows what was chosen; else the saved week. */
export function draftWeek(draft: FormData | null, kind: keyof typeof KINDS, saved: (Span | null)[]): (Span | null)[] {
  if (!draft) return saved;
  const words = KINDS[kind];
  return saved.map((span, day) => {
    if (draft.get(`${words.flag}-${day}`) !== "on") return null;
    const starts = Number(draft.get(`${words.starts}-${day}`));
    const ends = Number(draft.get(`${words.ends}-${day}`));
    return Number.isFinite(starts) && Number.isFinite(ends) ? { starts, ends } : span;
  });
}

/**
 * A week of hours, Monday first: for each day "Open" or "Closed" (a stylist's "Works" or "Off") and, when open, a
 * start and end in 15-minute steps from 6:00 AM to 10:00 PM. Field names match what the settings actions read.
 */
export function HoursEditor({
  kind,
  hours,
  error,
}: {
  kind: keyof typeof KINDS;
  hours: (Span | null)[];
  error: FormProblem | null;
}) {
  const words = KINDS[kind];
  const [open, setOpen] = useState(() => hours.map((span) => span !== null));
  return (
    <div className="divide-y divide-fl-line border-y border-fl-line">
      {hours.map((span, day) => {
        const name = weekdayName(day);
        const problem = error?.field === `hours-${day}` ? error.message : null;
        const shown = span ?? DEFAULT_SPAN;
        const choose = (value: boolean) => setOpen((days) => days.map((was, d) => (d === day ? value : was)));
        return (
          <fieldset
            key={name}
            data-problem={problem ? "true" : undefined}
            aria-describedby={problem ? `hours-${day}-problem` : undefined}
            className="py-3"
          >
            <legend className="sr-only">{name}</legend>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <span aria-hidden="true" className="w-28 font-semibold">
                {name}
              </span>
              <div className="inline-flex rounded-lg bg-fl-page p-0.5 ring-1 ring-fl-line">
                {[true, false].map((value) => (
                  <label
                    key={String(value)}
                    className="cursor-pointer rounded-md px-3 py-1.5 text-[14px] font-semibold text-fl-muted has-[:checked]:bg-fl-surface has-[:checked]:text-fl-ink has-[:checked]:shadow-[0_1px_2px_rgb(19_32_26/0.14)] has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-fl-ink"
                  >
                    <input
                      type="radio"
                      name={`${words.flag}-${day}`}
                      value={value ? "on" : "off"}
                      checked={open[day] === value}
                      onChange={() => choose(value)}
                      className="sr-only"
                    />
                    {value ? words.on : words.off}
                  </label>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <TimeSelect label={words.from} name={`${words.starts}-${day}`} value={shown.starts} disabled={!open[day]} />
                <TimeSelect label={words.to} name={`${words.ends}-${day}`} value={shown.ends} disabled={!open[day]} />
              </div>
            </div>
            {problem && (
              <p id={`hours-${day}-problem`} className="mt-2 text-[14px] font-semibold text-fl-danger">
                {problem}
              </p>
            )}
          </fieldset>
        );
      })}
    </div>
  );
}

function TimeSelect({ label, name, value, disabled }: { label: string; name: string; value: number; disabled: boolean }) {
  return (
    <label className={`flex items-center gap-2 text-[14px] ${disabled ? "text-fl-muted" : ""}`}>
      <span>{label}</span>
      <select name={name} defaultValue={String(value)} disabled={disabled} className={`${field} w-auto py-1.5 disabled:opacity-50`}>
        {TIMES.map((minutes) => (
          <option key={minutes} value={minutes}>
            {formatClock(minutes)}
          </option>
        ))}
      </select>
    </label>
  );
}
