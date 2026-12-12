import { readNdjson } from "./ndjson";
import type { Book, ExportRun, RunEvent, RunInput } from "./types";

export const RUN_URL = "/api/py/scraper/run";
export const EXPORT_URL = "/api/py/scraper/export";
export const BUSY_MESSAGE = "The scraper isn't answering. Try again in a minute.";
export const DOWNLOAD_FAILED = "The file didn't download. Try again in a minute.";

export type RunErrorKind = "rate_limited" | "busy";

/** A refusal or failure, with the words to show the visitor. */
export class RunError extends Error {
  readonly kind: RunErrorKind;

  constructor(kind: RunErrorKind, message: string) {
    super(message);
    this.name = "RunError";
    this.kind = kind;
  }
}

type Fetch = typeof fetch;
const browserFetch: Fetch = (input, init) => fetch(input, init);
const EVENT_TYPES = new Set(["page", "book", "note", "done"]);

/**
 * Starts a run and gives back its events as they stream in. Fails with a RunError before the stream starts: the
 * service's own words for a limit or for a scraper that isn't set up, or BUSY_MESSAGE for anything else. A Stop
 * (`signal` aborted) stays an AbortError. Once the stream has started, a dropped connection or a cut-off line comes
 * out of the events as an error of its own.
 */
export async function startRun(input: RunInput, signal: AbortSignal, fetchImpl: Fetch = browserFetch) {
  let response: Response;
  try {
    response = await fetchImpl(RUN_URL, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input),
      signal,
    });
  } catch (error) {
    if (signal.aborted) throw error;
    throw new RunError("busy", BUSY_MESSAGE);
  }
  if (!response.ok || !response.body) throw await refusal(response, BUSY_MESSAGE);
  return events(response.body);
}

async function* events(body: ReadableStream<Uint8Array>): AsyncGenerator<RunEvent> {
  for await (const value of readNdjson(body)) {
    // Anything that isn't an event this page knows, from a newer service, say, is passed over.
    if (typeof value === "object" && value !== null && EVENT_TYPES.has((value as { type?: unknown }).type as string)) {
      yield value as RunEvent;
    }
  }
}

/**
 * The table's rows as an Excel or CSV file, made by the service so it matches the command-line tool's, and the
 * name to save it under.
 */
export async function downloadRun(
  format: "xlsx" | "csv",
  run: ExportRun,
  books: Book[],
  fetchImpl: Fetch = browserFetch,
): Promise<{ blob: Blob; name: string }> {
  let response: Response;
  try {
    response = await fetchImpl(`${EXPORT_URL}?format=${format}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ run, books }),
    });
  } catch {
    throw new RunError("busy", DOWNLOAD_FAILED);
  }
  if (!response.ok) throw await refusal(response, DOWNLOAD_FAILED);
  const name = /filename="([^"]+)"/.exec(response.headers.get("content-disposition") ?? "")?.[1];
  return { blob: await response.blob(), name: name ?? `books-${run.categorySlug}-${utcDay()}.${format}` };
}

/** The service's words for a limit or for not being set up; the fallback for anything else. */
async function refusal(response: Response, fallback: string): Promise<RunError> {
  const detail = await serviceDetail(response);
  if (detail && response.status === 429) return new RunError("rate_limited", detail.message);
  // Trying again won't help a scraper that's missing its secret, so the visitor is told what's wrong.
  if (detail && response.status === 503 && detail.code === "not_set_up") return new RunError("busy", detail.message);
  return new RunError("busy", fallback);
}

/** The service's `{ detail: { code, message } }`, or null when the answer came from somewhere else. */
async function serviceDetail(response: Response): Promise<{ code?: string; message: string } | null> {
  try {
    const body = (await response.json()) as { detail?: { code?: unknown; message?: unknown } } | null;
    const detail = body?.detail;
    if (typeof detail?.message !== "string") return null;
    return { code: typeof detail.code === "string" ? detail.code : undefined, message: detail.message };
  } catch {
    return null;
  }
}

/** Today as the service names its files: the UTC date. */
function utcDay(): string {
  return new Date().toISOString().slice(0, 10);
}
