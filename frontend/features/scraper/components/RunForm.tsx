"use client";

import { useId } from "react";
import { ALL_BOOKS, CATEGORIES, MAX_PAGES, type ScraperCategory, findCategory, maxPages } from "../categories";
import type { RunInput } from "../types";

const CONTROL =
  "mt-1 h-10 rounded-md border border-ink/25 bg-surface px-2.5 text-base disabled:bg-tint disabled:text-muted sm:text-[15px]";

const label = (category: ScraperCategory) =>
  `${category.name} (${category.books.toLocaleString("en-GB")} ${category.books === 1 ? "book" : "books"})`;

// All books first, then the categories by name: easier to find in a long list than the shop's own order.
const OPTIONS = [ALL_BOOKS, ...[...CATEGORIES].sort((a, b) => a.name.localeCompare(b.name))];

/**
 * What to collect: a category, how many of its pages, and whether to open each book's own page. While a run is on,
 * the choices hold still and the button stops the run.
 */
export function RunForm({
  choice,
  running,
  onChange,
  onRun,
  onStop,
}: {
  choice: RunInput;
  running: boolean;
  onChange: (choice: RunInput) => void;
  onRun: () => void;
  onStop: () => void;
}) {
  const ids = { category: useId(), pages: useId(), pagesNote: useId() };
  const category = findCategory(choice.category) ?? ALL_BOOKS;
  const most = maxPages(category);

  return (
    <form
      className="px-5 pt-5 pb-6 sm:px-6"
      onSubmit={(event) => {
        event.preventDefault();
        if (running) onStop();
        else onRun();
      }}
    >
      <div className="flex flex-wrap items-end gap-x-5 gap-y-4">
        <div className="w-full sm:w-80">
          <label htmlFor={ids.category} className="block text-sm font-bold">
            Category
          </label>
          <select
            id={ids.category}
            value={choice.category}
            disabled={running}
            onChange={(event) => {
              const next = findCategory(event.target.value) ?? ALL_BOOKS;
              onChange({ ...choice, category: next.slug, pages: Math.min(choice.pages, maxPages(next)) });
            }}
            className={`${CONTROL} w-full`}
          >
            {OPTIONS.map((option) => (
              <option key={option.slug} value={option.slug}>
                {label(option)}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor={ids.pages} className="block text-sm font-bold">
            Pages
          </label>
          <div className="flex items-center gap-2.5">
            <select
              id={ids.pages}
              value={choice.pages}
              disabled={running}
              aria-describedby={ids.pagesNote}
              onChange={(event) => onChange({ ...choice, pages: Number(event.target.value) })}
              className={`${CONTROL} w-20`}
            >
              {Array.from({ length: most }, (_, i) => i + 1).map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
            <span id={ids.pagesNote} className="mt-1 text-sm text-muted">
              of {category.pages.toLocaleString("en-GB")}
              {category.pages > MAX_PAGES ? `, up to ${MAX_PAGES} a run` : ""}
            </span>
          </div>
        </div>
      </div>
      <label className="mt-4 flex items-start gap-2.5 text-[15px] leading-snug">
        <input
          type="checkbox"
          checked={choice.details}
          disabled={running}
          onChange={(event) => onChange({ ...choice, details: event.target.checked })}
          className="mt-0.5 size-4 shrink-0 accent-action"
        />
        <span>
          {"Open each book's page for its stock count and code"} <span className="text-muted">(slower)</span>
        </span>
      </label>
      <button
        type="submit"
        className={`mt-5 rounded-md px-4 py-2.5 text-sm font-bold text-white ${running ? "bg-ink" : "bg-action"}`}
      >
        {running ? "Stop" : "Run the scraper"}
      </button>
    </form>
  );
}
