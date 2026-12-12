import { BOOKS_PER_PAGE, MAX_BOOKS, type ScraperCategory } from "./categories";
import type { Book, BookEvent, DoneEvent, ExportRun, PageEvent, RunEvent, Source } from "./types";

/** How many of the latest requests and notes the log keeps. */
export const LOG_LINES = 8;
export const TIME_LIMIT_SECONDS = 40;
const SHOP = "https://books.toscrape.com/";

export type LogLine =
  | { id: number; kind: "request"; path: string; status: number; result: string; failed: boolean }
  | { id: number; kind: "note"; message: string };

export type RunPhase = "idle" | "running" | "finished";

export type RunState = {
  phase: RunPhase;
  category: ScraperCategory | null;
  details: boolean;
  startedAt: string | null;
  startedMs: number;
  /** The latest listing page, and how many the run reads: what was asked for until the first page says. */
  page: number;
  pages: number;
  /** How many books the run should bring, for the progress bar. */
  expected: number;
  /** The table, in listing order; `indexes` holds each row's number in the run. */
  rows: Book[];
  indexes: number[];
  /** Rows by where their data came from. */
  counts: Record<Source, number>;
  /** The latest requests and notes, newest first. */
  log: LogLine[];
  notes: string[];
  seconds: number | null;
  /** Why the run ended, when it didn't simply finish: stopped, a limit, the shop down, a dropped connection. */
  outcome: string | null;
  /** "11 books · £14.75 to £58.11 · 11 in stock", once a run with rows is over. */
  summary: string | null;
  /** What the polite status says: each finished page, then the result. */
  announcement: string;
  nextLogId: number;
};

export type RunAction =
  | { type: "start"; category: ScraperCategory; pages: number; details: boolean; startedAt: string; startedMs: number }
  | { type: "event"; event: RunEvent }
  | { type: "stop"; seconds: number }
  | { type: "fail"; reason: "dropped"; seconds: number }
  | { type: "fail"; reason: "refused"; message: string };

export const initialRunState: RunState = {
  phase: "idle",
  category: null,
  details: true,
  startedAt: null,
  startedMs: 0,
  page: 0,
  pages: 0,
  expected: 0,
  rows: [],
  indexes: [],
  counts: { site: 0, cache: 0, saved: 0 },
  log: [],
  notes: [],
  seconds: null,
  outcome: null,
  summary: null,
  announcement: "",
  nextLogId: 0,
};

const books = (n: number) => `${n} ${n === 1 ? "book" : "books"}`;
const money = new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" });

export function runReducer(state: RunState, action: RunAction): RunState {
  switch (action.type) {
    case "start":
      return {
        ...initialRunState,
        phase: "running",
        category: action.category,
        details: action.details,
        startedAt: action.startedAt,
        startedMs: action.startedMs,
        pages: action.pages,
        expected: expectedBooks(action.category, action.pages),
      };
    case "event":
      // A Stop can leave a few lines already read: once the run is over, they change nothing.
      return state.phase === "running" ? onEvent(state, action.event) : state;
    case "stop":
      return state.phase === "running" ? finish(state, `Stopped after ${books(state.rows.length)}.`, action.seconds) : state;
    case "fail":
      if (state.phase !== "running") return state;
      if (action.reason === "refused") return finish(state, action.message, null);
      return finish(
        state,
        state.rows.length > 0
          ? `The connection dropped after ${books(state.rows.length)}. Run it again to finish.`
          : "The connection dropped before any books arrived. Run it again.",
        action.seconds,
      );
  }
}

function onEvent(state: RunState, event: RunEvent): RunState {
  switch (event.type) {
    case "page":
      return {
        ...logged(state, request(event.path, event.status, pageResult(event))),
        page: event.page,
        pages: event.pages,
        expected: state.category && event.page === 1 ? expectedBooks(state.category, event.pages) : state.expected,
        announcement:
          event.page > 1 ? `Page ${event.page - 1} of ${event.pages} done: ${books(state.rows.length)} so far.` : state.announcement,
      };
    case "book": {
      const next = { ...placed(state, event), counts: { ...state.counts, [event.from]: state.counts[event.from] + 1 } };
      return event.path === null || event.status === null
        ? next
        : logged(next, request(event.path, event.status, bookResult(event, event.status)));
    }
    case "note":
      return { ...logged(state, { kind: "note", message: event.message }), notes: [...state.notes, event.message] };
    case "done":
      return finish(state, doneOutcome(event, state.rows.length), event.seconds);
  }
}

/** The row in its place by the run's numbering, which the service keeps in listing order. */
function placed(state: RunState, event: BookEvent): RunState {
  const at = state.indexes.findIndex((index) => index >= event.index);
  const position = at === -1 ? state.indexes.length : at;
  const replace = at !== -1 && state.indexes[at] === event.index ? 1 : 0;
  const rows = [...state.rows];
  const indexes = [...state.indexes];
  rows.splice(position, replace, event.book);
  indexes.splice(position, replace, event.index);
  return { ...state, rows, indexes };
}

type Logged = { kind: "request"; path: string; status: number; result: string; failed: boolean } | { kind: "note"; message: string };

function logged(state: RunState, line: Logged): RunState {
  return {
    ...state,
    log: [{ ...line, id: state.nextLogId }, ...state.log].slice(0, LOG_LINES),
    nextLogId: state.nextLogId + 1,
  };
}

const request = (path: string, status: number, { result, failed }: { result: string; failed: boolean }): Logged => ({
  kind: "request",
  path,
  status,
  result,
  failed,
});

const ok = (status: number) => status >= 200 && status < 300;
// A page that answered 200 but wasn't the page (a maintenance page, say) couldn't be read.
const failure = (status: number) => ({
  result: status === 0 ? "no answer" : ok(status) ? "couldn't be read" : "didn't load",
  failed: true,
});

function ago(minutes: number | null): string {
  const m = minutes ?? 0;
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  const hours = Math.floor(m / 60);
  if (hours < 48) return `${hours} ${hours === 1 ? "hour" : "hours"} ago`;
  return `${Math.floor(hours / 24)} days ago`;
}

function pageResult(event: PageEvent) {
  if (!event.loaded) return failure(event.status);
  if (event.from === "cache") return { result: `${books(event.books)}, cached ${ago(event.age)}`, failed: false };
  if (event.from === "saved") return { result: `${books(event.books)}, copy saved ${ago(event.age)}`, failed: false };
  return ok(event.status) ? { result: books(event.books), failed: false } : failure(event.status);
}

function bookResult(event: BookEvent, status: number) {
  if (event.loaded === false) return failure(status);
  // Data that wasn't fetched just now has an age.
  if (event.age === null) return ok(status) ? { result: "from the shop", failed: false } : failure(status);
  return { result: event.from === "cache" ? `cached ${ago(event.age)}` : `copy saved ${ago(event.age)}`, failed: false };
}

function doneOutcome(event: DoneEvent, rows: number): string | null {
  switch (event.reason) {
    case "book_limit":
      return `Stopped at the ${MAX_BOOKS}-book limit.`;
    case "time_limit":
      return `Stopped at the ${TIME_LIMIT_SECONDS}-second limit after ${books(event.books)}.`;
    case "site_down":
      return "The shop didn't answer and there's no saved copy yet. Try again in a few minutes.";
    case "complete":
      return rows > 0 ? null : "The shop listed no books there.";
  }
}

function finish(state: RunState, outcome: string | null, seconds: number | null): RunState {
  const parts = state.rows.length > 0 ? summaryParts(state.rows, state.counts) : null;
  return {
    ...state,
    phase: "finished",
    outcome,
    seconds,
    summary: parts ? parts.join(" · ") : null,
    // Read aloud with commas: some screen readers say "dot" for a middle dot.
    announcement: outcome ?? (parts ? `Done: ${parts.join(", ")}.` : ""),
  };
}

function summaryParts(rows: Book[], counts: Record<Source, number>): string[] {
  const parts = [books(rows.length)];
  const prices = rows.map((row) => row.price).filter((price): price is number => price !== null);
  if (prices.length > 0) {
    const [low, high] = [Math.min(...prices), Math.max(...prices)];
    parts.push(low === high ? money.format(low) : `${money.format(low)} to ${money.format(high)}`);
  }
  parts.push(`${rows.filter((row) => row.inStock === true).length} in stock`);
  if (counts.cache > 0) parts.push(`${counts.cache} from the cache`);
  if (counts.saved > 0) parts.push(`${counts.saved} from a saved copy`);
  return parts;
}

/** As many books as the pages hold, the category has and the run may keep. */
function expectedBooks(category: ScraperCategory, pages: number): number {
  return Math.min(category.books, pages * BOOKS_PER_PAGE, MAX_BOOKS);
}

/** "Page 1 of 2 · 14 of 40 books · 3.1 s". */
export function progressLine(state: RunState, seconds: number): string {
  return `Page ${Math.max(state.page, 1)} of ${state.pages} · ${state.rows.length} of ${books(state.expected)} · ${seconds.toFixed(1)} s`;
}

/** The run for the downloaded file's Run sheet, or null when there's nothing to download. */
export function exportRunOf(state: RunState): ExportRun | null {
  if (!state.category || !state.startedAt || state.rows.length === 0) return null;
  return {
    site: siteOf(state.rows[0].url),
    category: state.category.name,
    categorySlug: state.category.slug,
    pages: state.page,
    details: state.details,
    startedAt: state.startedAt,
    seconds: state.seconds ?? 0,
    fromSite: state.counts.site,
    fromCache: state.counts.cache,
    saved: state.counts.saved,
  };
}

/** The shop the rows came from, which the service checks against its own before it makes a file. */
function siteOf(url: string): string {
  try {
    return `${new URL(url).origin}/`;
  } catch {
    return SHOP;
  }
}
