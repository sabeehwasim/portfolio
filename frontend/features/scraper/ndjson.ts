/** A line of the stream that isn't JSON: the answer was cut short or isn't the scraper's. */
export class BrokenStreamError extends Error {
  constructor(message = "A line of the scraper's answer wasn't JSON.") {
    super(message);
    this.name = "BrokenStreamError";
  }
}

function parse(line: string): unknown {
  try {
    return JSON.parse(line);
  } catch {
    throw new BrokenStreamError();
  }
}

/**
 * The values in a stream of newline-separated JSON, as they arrive. A line, or a character such as "£", may be split
 * across network chunks; the last line may have no newline. Stopping early cancels the body, which closes the
 * connection, so the service stops working for a reader who has gone.
 */
export async function* readNdjson(body: ReadableStream<Uint8Array>): AsyncGenerator<unknown> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffered = "";
  let finished = false;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buffered += decoder.decode(value, { stream: true });
      let newline = buffered.indexOf("\n");
      while (newline !== -1) {
        const line = buffered.slice(0, newline);
        buffered = buffered.slice(newline + 1);
        if (line.trim()) yield parse(line);
        newline = buffered.indexOf("\n");
      }
    }
    buffered += decoder.decode();
    finished = true;
    if (buffered.trim()) yield parse(buffered);
  } finally {
    if (!finished) await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}
