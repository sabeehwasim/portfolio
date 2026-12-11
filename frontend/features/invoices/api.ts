import type { ConvertResponse } from "./types";

export const CONVERT_URL = "/api/py/invoices/convert";
export const BUSY_MESSAGE = "The converter isn't answering. Try again in a minute.";
const TOO_LARGE = "The files come to more than 4 MB. Choose fewer or smaller files.";

export type ConvertErrorKind = "limit" | "rate_limited" | "busy";

/** A refusal or failure, with the words to show the visitor. */
export class ConvertError extends Error {
  readonly kind: ConvertErrorKind;

  constructor(kind: ConvertErrorKind, message: string) {
    super(message);
    this.name = "ConvertError";
    this.kind = kind;
  }
}

type Options = { fetchImpl?: typeof fetch; timeoutMs?: number };

/**
 * Sends the PDFs to the converter and returns what it read. Fails with a ConvertError: the service's own words for
 * a limit, or BUSY_MESSAGE for anything else, including no answer within the timeout.
 */
export async function convertInvoices(files: File[], opts: Options = {}): Promise<ConvertResponse> {
  const { fetchImpl = (input, init) => fetch(input, init), timeoutMs = 60_000 } = opts;
  const body = new FormData();
  for (const file of files) body.append("files", file, file.name);
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new ConvertError("busy", BUSY_MESSAGE));
    }, timeoutMs);
  });
  try {
    return await Promise.race([send(fetchImpl, body, controller.signal), timeout]);
  } catch (error) {
    throw error instanceof ConvertError ? error : new ConvertError("busy", BUSY_MESSAGE);
  } finally {
    clearTimeout(timer);
  }
}

async function send(fetchImpl: typeof fetch, body: FormData, signal: AbortSignal): Promise<ConvertResponse> {
  const response = await fetchImpl(CONVERT_URL, { method: "POST", body, signal });
  if (response.ok) return (await response.json()) as ConvertResponse;
  const message = await serviceMessage(response);
  if (message && response.status === 429) throw new ConvertError("rate_limited", message);
  if (message && (response.status === 400 || response.status === 413)) throw new ConvertError("limit", message);
  // The platform refuses an oversized body itself, before the service sees it.
  if (response.status === 413) throw new ConvertError("limit", TOO_LARGE);
  throw new ConvertError("busy", BUSY_MESSAGE);
}

/** The service's `{ detail: { message } }`, or null when the answer came from somewhere else. */
async function serviceMessage(response: Response): Promise<string | null> {
  try {
    const body = (await response.json()) as { detail?: { message?: unknown } } | null;
    return typeof body?.detail?.message === "string" ? body.detail.message : null;
  } catch {
    return null;
  }
}
