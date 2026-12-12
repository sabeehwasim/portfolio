/**
 * What the scraper service streams (backend/app/scraper/run.py), one JSON object a line, and what the export takes
 * back. `from` says where a page's data came from: the shop just now, the page cache (under an hour old), or a saved
 * copy (up to 30 days old, used only when the shop didn't answer). `age` is that data's age in whole minutes.
 */
export type Source = "site" | "cache" | "saved";

/** One row of the table. Stock and code are empty without book pages, or when a book's page didn't load. */
export type Book = {
  title: string;
  url: string;
  price: number | null;
  rating: number | null;
  inStock: boolean | null;
  stock: number | null;
  upc: string | null;
  category: string | null;
};

/**
 * A listing page: its status, how many books it listed, and where it came from. `loaded` is false when the page's
 * data couldn't be had: no answer, an error, or a page that came back but wasn't a listing.
 */
export type PageEvent = {
  type: "page";
  page: number;
  pages: number;
  path: string;
  status: number;
  books: number;
  from: Source;
  age: number | null;
  loaded: boolean;
};

/**
 * A book, in listing order. Path, status, age and `loaded` describe its own page, and are null without book pages.
 */
export type BookEvent = {
  type: "book";
  index: number;
  book: Book;
  from: Source;
  path: string | null;
  status: number | null;
  age: number | null;
  loaded: boolean | null;
};

export type NoteEvent = { type: "note"; message: string };

export type DoneReason = "complete" | "book_limit" | "time_limit" | "site_down";

/** The run's end, always last. The counts are rows, by where each row's data came from. */
export type DoneEvent = {
  type: "done";
  books: number;
  seconds: number;
  fromSite: number;
  fromCache: number;
  saved: number;
  stopped: boolean;
  reason: DoneReason;
};

export type RunEvent = PageEvent | BookEvent | NoteEvent | DoneEvent;

/** What the visitor asked for. */
export type RunInput = { category: string; pages: number; details: boolean };

/** The run as the downloaded file's Run sheet records it. */
export type ExportRun = {
  site: string;
  category: string;
  categorySlug: string;
  pages: number;
  details: boolean;
  startedAt: string;
  seconds: number;
  fromSite: number;
  fromCache: number;
  saved: number;
};
