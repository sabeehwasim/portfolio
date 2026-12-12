import { describe, expect, it } from "vitest";
import { BrokenStreamError, readNdjson } from "@/features/scraper/ndjson";

/** A body that hands over these chunks one at a time, as a network would. */
function body(chunks: (string | Uint8Array)[], onCancel?: () => void): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  return new ReadableStream<Uint8Array>({
    pull(controller) {
      const chunk = chunks.shift();
      if (chunk === undefined) controller.close();
      else controller.enqueue(typeof chunk === "string" ? encoder.encode(chunk) : chunk);
    },
    cancel: onCancel,
  });
}

async function readAll(stream: ReadableStream<Uint8Array>): Promise<unknown[]> {
  const values: unknown[] = [];
  for await (const value of readNdjson(stream)) values.push(value);
  return values;
}

describe("readNdjson", () => {
  it("reads lines split across chunks", async () => {
    const chunks = ['{"type":"page","pa', 'ge":1}\n{"type":"note",', '"message":"Hello"}\n'];
    expect(await readAll(body(chunks))).toEqual([
      { type: "page", page: 1 },
      { type: "note", message: "Hello" },
    ]);
  });

  it("splits a pound sign across chunks", async () => {
    const bytes = new TextEncoder().encode('{"t":"£1"}\n');
    // "£" is the two bytes C2 A3 in UTF-8: the cut falls between them.
    const cut = bytes.indexOf(0xa3);
    expect(await readAll(body([bytes.slice(0, cut), bytes.slice(cut)]))).toEqual([{ t: "£1" }]);
  });

  it("reads a last line without a newline", async () => {
    expect(await readAll(body(['{"a":1}\n{"b":2}']))).toEqual([{ a: 1 }, { b: 2 }]);
  });

  it("skips blank lines", async () => {
    expect(await readAll(body(['{"a":1}\n\n', '\n{"b":2}\n']))).toEqual([{ a: 1 }, { b: 2 }]);
  });

  it("a broken line throws BrokenStreamError", async () => {
    const seen: unknown[] = [];
    const reading = (async () => {
      for await (const value of readNdjson(body(['{"a":1}\n{"b":\n']))) seen.push(value);
    })();
    await expect(reading).rejects.toBeInstanceOf(BrokenStreamError);
    expect(seen).toEqual([{ a: 1 }]);
  });

  it("cancels the body when the reading stops early, so the connection closes", async () => {
    let cancelled = false;
    for await (const value of readNdjson(body(['{"a":1}\n', '{"b":2}\n'], () => (cancelled = true)))) {
      expect(value).toEqual({ a: 1 });
      break;
    }
    expect(cancelled).toBe(true);
  });
});
