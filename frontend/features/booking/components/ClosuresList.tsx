"use client";

import { addClosureAction, removeClosureAction } from "../actions";
import type { DayOff } from "../queries/settings";
import { formatLongDate } from "../time";
import { ActionButton } from "./ActionButton";
import { ActionForm, draftValue, FieldLabel, FieldProblem, problemProps } from "./ActionForm";
import { field, outlineButton } from "./styles";

/**
 * The studio's closures, or one stylist's days off (`staffId`): the ones coming up, each with Remove, and a form to
 * add a date from today to 90 days ahead with an optional reason.
 */
export function ClosuresList({
  closures,
  staffId,
  today,
  last,
}: {
  closures: DayOff[];
  staffId: number | null;
  today: string;
  last: string;
}) {
  const studio = staffId === null;
  return (
    <div>
      {closures.length === 0 ? (
        <p className="text-fl-muted">{studio ? "No closures coming up." : "No days off coming up."}</p>
      ) : (
        <ul className="divide-y divide-fl-line border-y border-fl-line">
          {closures.map((closure) => {
            const day = formatLongDate(closure.date);
            return (
              <li key={closure.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <p className="font-semibold">{day}</p>
                  <p className="text-[14px] text-fl-muted">{closure.reason || "No reason given"}</p>
                </div>
                <ActionButton
                  action={removeClosureAction}
                  fields={{ id: closure.id }}
                  label="Remove"
                  pendingLabel="Removing…"
                  accessibleLabel={`Remove ${day}`}
                  className={`${outlineButton} py-1.5`}
                />
              </li>
            );
          })}
        </ul>
      )}
      <ActionForm
        action={addClosureAction}
        submitLabel={studio ? "Close that day" : "Add day off"}
        pendingLabel="Adding…"
        className="mt-5"
      >
        {({ draft, problem }) => (
          <div className="grid gap-4 sm:grid-cols-[200px_minmax(0,1fr)]">
            {!studio && <input type="hidden" name="staffId" value={staffId} />}
            <div>
              <FieldLabel htmlFor={`closure-date-${staffId ?? "studio"}`}>Date</FieldLabel>
              <input
                id={`closure-date-${staffId ?? "studio"}`}
                type="date"
                name="date"
                min={today}
                max={last}
                defaultValue={draftValue(draft, "date", "")}
                className={field}
                {...problemProps("date", problem)}
              />
              <FieldProblem name="date" problem={problem} />
            </div>
            <div>
              <FieldLabel htmlFor={`closure-reason-${staffId ?? "studio"}`} note="(optional)">
                Reason
              </FieldLabel>
              <input
                id={`closure-reason-${staffId ?? "studio"}`}
                name="reason"
                maxLength={60}
                autoComplete="off"
                defaultValue={draftValue(draft, "reason", "")}
                className={field}
                {...problemProps("reason", problem)}
              />
              <FieldProblem name="reason" problem={problem} />
            </div>
          </div>
        )}
      </ActionForm>
    </div>
  );
}
