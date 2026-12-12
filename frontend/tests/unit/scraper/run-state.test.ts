import { describe, expect, it } from "vitest";
import { findCategory } from "@/features/scraper/categories";
import {
  LOG_LINES,
  type LogLine,
  type RunAction,
  exportRunOf,
  initialRunState,
  progressLine,
  runReducer,
} from "@/features/scraper/run-state";
import type { RunEvent } from "@/features/scraper/types";
import { SHOP, bookEvent, done, note, onePage, pageEvent } from "./fixtures";

function start(slug = "travel_2", pages = 1, details = true): RunAction {
  const category = findCategory(slug);
  if (!category) throw new Error(`No category ${slug}`);
  return { type: "start", category, pages, details, startedAt: "2026-12-12T10:00:00.000Z", startedMs: 1_000 };
}

const fed = (...events: RunEvent[]): RunAction[] => events.map((event) => ({ type: "event", event }));
const play = (...actions: RunAction[]) => actions.reduce(runReducer, initialRunState);
const words = (line: LogLine) => (line.kind === "request" ? `${line.path} ${line.status} ${line.result}` : line.message);

describe("runReducer", () => {
  it("counts pages and books and keeps rows in index order", () => {
    const state = play(
      start("mystery_3", 2),
      ...fed(pageEvent(1, 2, 2), bookEvent(2), bookEvent(1), pageEvent(2, 2, 1), bookEvent(3)),
    );
    expect(state.phase).toBe("running");
    expect([state.page, state.pages, state.expected]).toEqual([2, 2, 32]);
    expect(state.rows.map((row) => row.title)).toEqual(["Book 1", "Book 2", "Book 3"]);
    expect(progressLine(state, 3.24)).toBe("Page 2 of 2 · 3 of 32 books · 3.2 s");
  });

  it("expects no more books than the pages hold or the 100-book limit allows", () => {
    expect(play(start("travel_2"), ...fed(pageEvent(1, 1, 11))).expected).toBe(11);
    expect(play(start("all", 2), ...fed(pageEvent(1, 2, 20))).expected).toBe(40);
    expect(play(start("all", 5), ...fed(pageEvent(1, 5, 20))).expected).toBe(100);
    // The shop has fewer pages than were asked for.
    expect(play(start("all", 5), ...fed(pageEvent(1, 2, 20))).expected).toBe(40);
  });

  it("keeps the last 8 log lines, newest first", () => {
    const state = play(start("all", 1), ...fed(...onePage(9)));
    expect(state.log).toHaveLength(LOG_LINES);
    expect(state.log.map((line) => (line.kind === "request" ? line.path : ""))).toEqual(
      [9, 8, 7, 6, 5, 4, 3, 2].map((n) => `/catalogue/book-${n}_${n}/index.html`),
    );
  });

  it("logs each request with its status and where its data came from", () => {
    const state = play(
      start("all", 1),
      ...fed(
        pageEvent(1, 1, 6, { from: "cache", age: 14 }),
        bookEvent(1),
        bookEvent(2, { from: "cache", age: 0 }),
        bookEvent(3, { from: "saved", status: 503, age: 180 }),
        bookEvent(4, { status: 500 }),
        bookEvent(5, { status: 0 }),
        bookEvent(6, { path: null, status: null }),
        note("2 book pages didn't load, so their stock and codes are empty."),
      ),
    );
    expect(state.log.map(words).reverse()).toEqual([
      "/catalogue/category/books/travel_2/index.html 200 6 books, cached 14 min ago",
      "/catalogue/book-1_1/index.html 200 from the shop",
      "/catalogue/book-2_2/index.html 200 cached just now",
      "/catalogue/book-3_3/index.html 503 copy saved 3 hours ago",
      "/catalogue/book-4_4/index.html 500 didn't load",
      "/catalogue/book-5_5/index.html 0 no answer",
      "2 book pages didn't load, so their stock and codes are empty.",
    ]);
    expect(state.notes).toEqual(["2 book pages didn't load, so their stock and codes are empty."]);
  });

  it("a page that came back but couldn't be read is logged as a failure, not as data from the shop", () => {
    const state = play(
      start("all", 1),
      ...fed(
        pageEvent(1, 1, 0, { loaded: false }),
        bookEvent(1, { loaded: false }),
        bookEvent(2, { status: 0, loaded: false }),
        bookEvent(3, { status: 503, loaded: false }),
      ),
    );
    expect(state.log.map(words).reverse()).toEqual([
      "/catalogue/category/books/travel_2/index.html 200 couldn't be read",
      "/catalogue/book-1_1/index.html 200 couldn't be read",
      "/catalogue/book-2_2/index.html 0 no answer",
      "/catalogue/book-3_3/index.html 503 didn't load",
    ]);
    expect(state.log.every((line) => line.kind === "request" && line.failed)).toBe(true);
  });

  it("says each finished page", () => {
    const state = play(start("mystery_3", 2), ...fed(pageEvent(1, 2, 2), bookEvent(1), bookEvent(2), pageEvent(2, 2, 1)));
    expect(state.announcement).toBe("Page 1 of 2 done: 2 books so far.");
  });

  it("a stop keeps the rows", () => {
    const state = play(start(), ...fed(...onePage(11).slice(0, 8)), { type: "stop", seconds: 2.5 });
    expect(state.phase).toBe("finished");
    expect(state.rows).toHaveLength(7);
    expect(state.outcome).toBe("Stopped after 7 books.");
    expect(state.announcement).toBe("Stopped after 7 books.");
    expect(state.seconds).toBe(2.5);
    expect(state.summary).toBe("7 books · £14.75 to £58.11 · 7 in stock");
  });

  it("a done event gives the summary: 11 books · £14.75 to £58.11 · 11 in stock", () => {
    const state = play(start(), ...fed(...onePage(11), done(11)));
    expect(state.phase).toBe("finished");
    expect(state.outcome).toBeNull();
    expect(state.summary).toBe("11 books · £14.75 to £58.11 · 11 in stock");
    // Read aloud with commas: some screen readers say "dot" for a middle dot.
    expect(state.announcement).toBe("Done: 11 books, £14.75 to £58.11, 11 in stock.");
    expect(state.seconds).toBe(3.2);
  });

  it("the summary says what came from the cache or a saved copy", () => {
    const state = play(
      start(),
      ...fed(
        pageEvent(1, 1, 3, { from: "saved", status: 0, age: 180 }),
        bookEvent(1, { from: "saved", age: 180 }),
        bookEvent(2, { from: "cache", age: 5 }),
        bookEvent(3, { book: { ...onePageBook(3), inStock: false, price: null } }),
        done(3, { fromSite: 1, fromCache: 1, saved: 1 }),
      ),
    );
    expect(state.summary).toBe("3 books · £14.75 to £45.17 · 2 in stock · 1 from the cache · 1 from a saved copy");
  });

  it("a time limit says: Stopped at the 40-second limit after 63 books.", () => {
    const state = play(start("all", 5), ...fed(pageEvent(1, 5, 20), done(63, { reason: "time_limit", stopped: true })));
    expect(state.outcome).toBe("Stopped at the 40-second limit after 63 books.");
  });

  it("a book limit says: Stopped at the 100-book limit.", () => {
    const state = play(start("all", 5), ...fed(pageEvent(1, 5, 20), done(100, { reason: "book_limit", stopped: true })));
    expect(state.outcome).toBe("Stopped at the 100-book limit.");
  });

  it("the shop down says: The shop didn't answer and there's no saved copy yet. Try again in a few minutes.", () => {
    const state = play(
      start(),
      ...fed(
        pageEvent(1, 1, 0, { status: 0 }),
        note("The shop didn't answer for page 1, and there's no saved copy yet."),
        done(0, { reason: "site_down", stopped: true, fromSite: 0 }),
      ),
    );
    expect(state.outcome).toBe("The shop didn't answer and there's no saved copy yet. Try again in a few minutes.");
    expect(state.announcement).toBe(state.outcome);
    expect(state.summary).toBeNull();
    expect(words(state.log[1])).toBe("/catalogue/category/books/travel_2/index.html 0 no answer");
  });

  it("a dropped connection says how many books arrived", () => {
    const state = play(start("mystery_3"), ...fed(...onePage(12)), { type: "fail", reason: "dropped", seconds: 4 });
    expect(state.outcome).toBe("The connection dropped after 12 books. Run it again to finish.");
    expect(play(start(), { type: "fail", reason: "dropped", seconds: 1 }).outcome).toBe(
      "The connection dropped before any books arrived. Run it again.",
    );
  });

  it("a refused run shows the service's words and no rows", () => {
    const message = "You've run the scraper 6 times this hour. Try again in 12 minutes.";
    const state = play(start(), { type: "fail", reason: "refused", message });
    expect([state.phase, state.outcome, state.announcement]).toEqual(["finished", message, message]);
    expect(state.rows).toEqual([]);
  });

  it("ignores what arrives after the run is over", () => {
    const stopped = play(start(), ...fed(...onePage(3)), { type: "stop", seconds: 1 }, ...fed(bookEvent(4), done(4)));
    expect(stopped.rows).toHaveLength(3);
    expect(stopped.outcome).toBe("Stopped after 3 books.");
    const finished = play(start(), ...fed(...onePage(2), done(2)), { type: "fail", reason: "dropped", seconds: 5 });
    expect(finished.outcome).toBeNull();
  });

  it("a new run starts clean", () => {
    const state = play(start(), ...fed(...onePage(2), done(2)), start("mystery_3", 2));
    expect(state).toMatchObject({ phase: "running", rows: [], log: [], notes: [], outcome: null, summary: null });
    expect(state.expected).toBe(32);
  });
});

describe("exportRunOf", () => {
  it("records the run for the file's Run sheet, with the shop taken from the rows' links", () => {
    const state = play(
      start(),
      ...fed(pageEvent(1, 1, 3), bookEvent(1), bookEvent(2, { from: "cache", age: 3 }), bookEvent(3)),
      ...fed(done(3, { seconds: 1.4, fromSite: 2, fromCache: 1 })),
    );
    expect(exportRunOf(state)).toEqual({
      site: SHOP,
      category: "Travel",
      categorySlug: "travel_2",
      pages: 1,
      details: true,
      startedAt: "2026-12-12T10:00:00.000Z",
      seconds: 1.4,
      fromSite: 2,
      fromCache: 1,
      saved: 0,
    });
  });

  it("has nothing to record without rows", () => {
    expect(exportRunOf(play(start(), { type: "stop", seconds: 1 }))).toBeNull();
  });
});

function onePageBook(n: number) {
  const event = bookEvent(n);
  return event.book;
}
