"use client";

import { type ReactNode, useId } from "react";
import { type DueFilter, type Filters, LABELS, type LabelId, NO_FILTERS, PEOPLE, type PersonId } from "../board";

const CONTROL = "mt-1 h-9 w-full rounded-lg border border-dw-line bg-dw-surface px-2.5 text-base sm:text-[14px]";

export function isFiltered(filters: Filters): boolean {
  return (
    filters.text.trim() !== "" ||
    filters.label !== NO_FILTERS.label ||
    filters.person !== NO_FILTERS.person ||
    filters.due !== NO_FILTERS.due
  );
}

/**
 * Search and filters over the board, how many cards they leave showing, and the board's actions. The count is a
 * status, so a screen reader hears it change.
 */
export function FilterBar({
  filters,
  shown,
  total,
  disabled,
  onChange,
  children,
}: {
  filters: Filters;
  shown: number;
  total: number;
  disabled: boolean;
  onChange: (filters: Filters) => void;
  /** The board's own actions, at the end of the bar. */
  children: ReactNode;
}) {
  const ids = { text: useId(), label: useId(), person: useId(), due: useId() };
  const filtered = isFiltered(filters);
  const set = (change: Partial<Filters>) => onChange({ ...filters, ...change });

  return (
    <div className="mt-6">
      <div className="flex flex-wrap items-end gap-x-3 gap-y-3">
        <div className="w-full sm:w-56">
          <label htmlFor={ids.text} className="block text-[13px] font-semibold">
            Search cards
          </label>
          <input
            id={ids.text}
            type="search"
            autoComplete="off"
            value={filters.text}
            onChange={(event) => set({ text: event.target.value })}
            className={CONTROL}
          />
        </div>
        <div className="min-w-[8.5rem] flex-1 sm:flex-none">
          <label htmlFor={ids.label} className="block text-[13px] font-semibold">
            Label
          </label>
          <select
            id={ids.label}
            value={filters.label}
            onChange={(event) => set({ label: event.target.value as LabelId | "all" })}
            className={CONTROL}
          >
            <option value="all">All labels</option>
            {Object.entries(LABELS).map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </div>
        <div className="min-w-[8.5rem] flex-1 sm:flex-none">
          <label htmlFor={ids.person} className="block text-[13px] font-semibold">
            Person
          </label>
          <select
            id={ids.person}
            value={filters.person}
            onChange={(event) => set({ person: event.target.value as PersonId | "all" })}
            className={CONTROL}
          >
            <option value="all">Everyone</option>
            {Object.entries(PEOPLE).map(([id, { name }]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </div>
        <div className="min-w-[8.5rem] flex-1 sm:flex-none">
          <label htmlFor={ids.due} className="block text-[13px] font-semibold">
            Due
          </label>
          <select
            id={ids.due}
            value={filters.due}
            onChange={(event) => set({ due: event.target.value as DueFilter })}
            className={CONTROL}
          >
            <option value="any">Any time</option>
            <option value="overdue">Overdue</option>
            <option value="week">Due in the next 7 days</option>
          </select>
        </div>
        <div className="ml-auto flex flex-wrap items-end gap-2">{children}</div>
      </div>
      <div className="mt-3 flex min-h-7 flex-wrap items-center gap-x-3 text-[13px]">
        <p role="status" className="font-semibold">
          {filtered && !disabled ? `Showing ${shown} of ${total} ${total === 1 ? "card" : "cards"}` : ""}
        </p>
        {filtered && (
          <button
            type="button"
            onClick={() => onChange(NO_FILTERS)}
            className="rounded-md px-1 font-semibold text-dw-link underline underline-offset-2 hover:decoration-2"
          >
            Clear filters
          </button>
        )}
      </div>
    </div>
  );
}
