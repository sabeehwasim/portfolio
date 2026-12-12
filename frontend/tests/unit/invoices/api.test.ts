import { afterEach, describe, expect, it, vi } from "vitest";
import { BUSY_MESSAGE, ConvertError, convertInvoices } from "@/features/invoices/api";
import type { ConvertResponse } from "@/features/invoices/types";

const RESPONSE: ConvertResponse = {
  invoices: [],
  summary: { read: 0, check: 0, partlyRead: 0, notRead: 0 },
  excel: { filename: "dotwell-invoices-2026-12-12.xlsx", base64: "UEsDBA==" },
};
const PDF = new File(["%PDF-"], "a.pdf", { type: "application/pdf" });

function reply(status: number, body: unknown): Response {
  return new Response(typeof body === "string" ? body : JSON.stringify(body), {
    status,
    headers: { "content-type": typeof body === "string" ? "text/plain" : "application/json" },
  });
}

async function failure(promise: Promise<unknown>): Promise<ConvertError> {
  const error = await promise.then(
    () => null,
    (reason: unknown) => reason,
  );
  expect(error).toBeInstanceOf(ConvertError);
  return error as ConvertError;
}

afterEach(() => {
  vi.useRealTimers();
});

describe("convertInvoices", () => {
  it("posts each file under “files” to the converter and returns its answer", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () => reply(200, RESPONSE));
    const files = [PDF, new File(["%PDF-"], "b.pdf", { type: "application/pdf" })];
    await expect(convertInvoices(files, { fetchImpl })).resolves.toEqual(RESPONSE);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe("/api/py/invoices/convert");
    expect(init?.method).toBe("POST");
    const sent = (init?.body as FormData).getAll("files") as File[];
    expect(sent.map((f) => f.name)).toEqual(["a.pdf", "b.pdf"]);
  });

  it.each([400, 413])("a %i is a limit, in the service's words", async (status) => {
    const message = "The files come to more than 4 MB. Choose fewer or smaller files.";
    const fetchImpl = vi.fn<typeof fetch>(async () => reply(status, { detail: { code: "too_large", message } }));
    const error = await failure(convertInvoices([PDF], { fetchImpl }));
    expect([error.kind, error.message]).toEqual(["limit", message]);
  });

  it("a 429 is the hourly limit, in the service's words", async () => {
    const message = "You've converted 20 batches this hour. Try again in 12 minutes.";
    const fetchImpl = vi.fn<typeof fetch>(async () => reply(429, { detail: { code: "rate_limited", message } }));
    const error = await failure(convertInvoices([PDF], { fetchImpl }));
    expect([error.kind, error.message]).toEqual(["rate_limited", message]);
  });

  it("a converter that isn't set up says so, in the service's words", async () => {
    const message = "The converter isn't set up yet.";
    const fetchImpl = vi.fn<typeof fetch>(async () => reply(503, { detail: { code: "not_set_up", message } }));
    const error = await failure(convertInvoices([PDF], { fetchImpl }));
    expect([error.kind, error.message]).toEqual(["busy", message]);
  });

  it("a 413 from the platform, without the service's message, still says the files are too big", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () => reply(413, "Request Entity Too Large"));
    const error = await failure(convertInvoices([PDF], { fetchImpl }));
    expect([error.kind, error.message]).toEqual([
      "limit",
      "The files come to more than 4 MB. Choose fewer or smaller files.",
    ]);
  });

  it.each([
    ["a server error", async () => reply(500, "Internal Server Error")],
    ["a 429 from the platform", async () => reply(429, "Too Many Requests")],
    ["a 503 from the platform", async () => reply(503, "Service Unavailable")],
    ["a 503 with some other code", async () => reply(503, { detail: { code: "other", message: "Elsewhere." } })],
    ["an answer that isn't JSON", async () => reply(200, "<html>")],
    ["a failed request", async () => Promise.reject(new TypeError("Failed to fetch"))],
  ])("%s means the converter is busy", async (_, respond) => {
    const fetchImpl = vi.fn<typeof fetch>(respond);
    const error = await failure(convertInvoices([PDF], { fetchImpl }));
    expect([error.kind, error.message]).toEqual(["busy", BUSY_MESSAGE]);
  });

  it("gives up after 60 seconds, cancelling the request", async () => {
    vi.useFakeTimers();
    const fetchImpl = vi.fn<typeof fetch>(() => new Promise<Response>(() => {}));
    const result = failure(convertInvoices([PDF], { fetchImpl }));
    await vi.advanceTimersByTimeAsync(59_999);
    expect(fetchImpl.mock.calls[0][1]?.signal?.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    const error = await result;
    expect([error.kind, error.message]).toEqual(["busy", BUSY_MESSAGE]);
    expect(fetchImpl.mock.calls[0][1]?.signal?.aborted).toBe(true);
  });
});
