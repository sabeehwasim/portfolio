import type { Book, BookEvent, DoneEvent, NoteEvent, PageEvent, RunEvent } from "@/features/scraper/types";

export const SHOP = "https://books.toscrape.com/";

// Eleven prices from £14.75 to £58.11, as a Travel run might find them.
export const PRICES = [45.17, 14.75, 23.21, 58.11, 30, 41.2, 19.99, 27.5, 35.4, 50, 22.1];

/** The nth book of a run, as the service sends it. */
export function book(n: number, overrides: Partial<Book> = {}): Book {
  return {
    title: `Book ${n}`,
    url: `${SHOP}catalogue/book-${n}_${n}/index.html`,
    price: PRICES[(n - 1) % PRICES.length],
    rating: 1 + (n % 5),
    inStock: true,
    stock: n,
    upc: `a2212481${String(n).padStart(8, "0")}`,
    category: "Travel",
    ...overrides,
  };
}

export function pageEvent(page: number, pages: number, books: number, extra: Partial<PageEvent> = {}): PageEvent {
  const path = `/catalogue/category/books/travel_2/${page === 1 ? "index" : `page-${page}`}.html`;
  return { type: "page", page, pages, path, status: 200, books, from: "site", age: null, loaded: true, ...extra };
}

export function bookEvent(index: number, extra: Partial<BookEvent> = {}): BookEvent {
  const path = `/catalogue/book-${index}_${index}/index.html`;
  return { type: "book", index, book: book(index), from: "site", path, status: 200, age: null, loaded: true, ...extra };
}

export const note = (message: string): NoteEvent => ({ type: "note", message });

export function done(books: number, extra: Partial<DoneEvent> = {}): DoneEvent {
  return {
    type: "done",
    books,
    seconds: 3.2,
    fromSite: books,
    fromCache: 0,
    saved: 0,
    stopped: false,
    reason: "complete",
    ...extra,
  };
}

/** A page of `count` books from 1, then those books, as one run streams them. */
export function onePage(count: number, pages = 1): RunEvent[] {
  return [pageEvent(1, pages, count), ...Array.from({ length: count }, (_, i) => bookEvent(i + 1))];
}

/** The events as the NDJSON the service streams. */
export const ndjson = (events: RunEvent[]): string => events.map((event) => `${JSON.stringify(event)}\n`).join("");
