import { describe, expect, it, vi } from "vitest";
import {
  BUSY_MESSAGE,
  DOWNLOAD_FAILED,
  EXPORT_URL,
  RUN_URL,
  RunError,
  downloadRun,
  startRun,
} from "@/features/scraper/api";
import type { ExportRun, RunEvent } from "@/features/scraper/types";
import { SHOP, book, done, ndjson, onePage } from "./fixtures";

const INPUT = { category: "travel_2", pages: 1, details: true };
const RUN: ExportRun = {
  site: SHOP,
  category: "Travel",
  categorySlug: "travel_2",
  pages: 1,
  details: true,
  startedAt: "2026-12-12T10:00:00.000Z",
  seconds: 3.2,
  fromSite: 2,
  fromCache: 0,
  saved: 0,
};

const signal = () => new AbortController().signal;
const stream = (text: string) => new Response(text, { headers: { "content-type": "application/x-ndjson" } });
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

async function refusal(promise: Promise<unknown>): Promise<RunError> {
  const error = await promise.then(
    () => null,
    (reason: unknown) => reason,
  );
  expect(error).toBeInstanceOf(RunError);
  return error as RunError;
}

async function collect(events: AsyncGenerator<RunEvent>): Promise<RunEvent[]> {
  const seen: RunEvent[] = [];
  for await (const event of events) seen.push(event);
  return seen;
}

describe("startRun", () => {
  it("posts the choice as JSON and gives back the run's events", async () => {
    const events = [...onePage(2), done(2)];
    const fetchImpl = vi.fn<typeof fetch>(async () => stream(ndjson(events)));
    expect(await collect(await startRun(INPUT, signal(), fetchImpl))).toEqual(events);
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe(RUN_URL);
    expect(init).toMatchObject({ method: "POST", body: JSON.stringify(INPUT) });
    expect(new Headers(init?.headers).get("content-type")).toBe("application/json");
  });

  it("skips lines that aren't events it knows", async () => {
    const text = `{"hello":1}\n[1,2]\n{"type":"later"}\n${ndjson([done(0)])}`;
    expect(await collect(await startRun(INPUT, signal(), async () => stream(text)))).toEqual([done(0)]);
  });

  it("a 429 is a RunError with the service's words", async () => {
    const message = "You've run the scraper 6 times this hour. Try again in 12 minutes.";
    const error = await refusal(
      startRun(INPUT, signal(), async () => json(429, { detail: { code: "rate_limited", message } })),
    );
    expect([error.kind, error.message]).toEqual(["rate_limited", message]);
  });

  it("a scraper that isn't set up says so", async () => {
    const message = "The scraper isn't set up right now.";
    const error = await refusal(startRun(INPUT, signal(), async () => json(503, { detail: { code: "not_set_up", message } })));
    expect([error.kind, error.message]).toEqual(["busy", message]);
  });

  it("anything else is busy: The scraper isn't answering. Try again in a minute.", async () => {
    const replies: (() => Promise<Response>)[] = [
      async () => new Response("<html>Bad gateway</html>", { status: 502 }),
      async () => json(422, { detail: [{ loc: ["body", "pages"], msg: "too big" }] }),
      async () => json(500, { detail: { code: "oops" } }),
      async () => {
        throw new TypeError("Failed to fetch");
      },
    ];
    for (const reply of replies) {
      const error = await refusal(startRun(INPUT, signal(), reply));
      expect([error.kind, error.message]).toEqual(["busy", BUSY_MESSAGE]);
    }
  });

  it("a Stop before the answer comes stays an abort", async () => {
    const controller = new AbortController();
    controller.abort();
    const fetchImpl = async (_url: RequestInfo | URL, init?: RequestInit) => {
      init?.signal?.throwIfAborted();
      return stream("");
    };
    await expect(startRun(INPUT, controller.signal, fetchImpl)).rejects.toMatchObject({ name: "AbortError" });
  });
});

describe("downloadRun", () => {
  it("posts the table and names the file as the service does", async () => {
    const fetchImpl = vi.fn<typeof fetch>(
      async () =>
        new Response("Title,Category\n", {
          headers: { "content-disposition": 'attachment; filename="books-travel_2-2026-12-12.csv"' },
        }),
    );
    const books = [book(1), book(2)];
    const { blob, name } = await downloadRun("csv", RUN, books, fetchImpl);
    expect(name).toBe("books-travel_2-2026-12-12.csv");
    expect(await blob.text()).toBe("Title,Category\n");
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe(`${EXPORT_URL}?format=csv`);
    expect(init).toMatchObject({ method: "POST", body: JSON.stringify({ run: RUN, books }) });
  });

  it("names the file itself if the service didn't", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-12T23:30:00Z"));
    try {
      const { name } = await downloadRun("xlsx", RUN, [book(1)], async () => new Response("PK"));
      expect(name).toBe("books-travel_2-2026-12-12.xlsx");
    } finally {
      vi.useRealTimers();
    }
  });

  it("a refused download is a RunError with the service's words", async () => {
    const message = "You've downloaded 30 files this hour. Try again in 5 minutes.";
    const error = await refusal(
      downloadRun("xlsx", RUN, [book(1)], async () => json(429, { detail: { code: "rate_limited", message } })),
    );
    expect([error.kind, error.message]).toEqual(["rate_limited", message]);
  });

  it("any other failure says the file didn't download", async () => {
    for (const reply of [async () => json(422, { detail: { code: "invalid", message: "These rows didn't come from a run of the scraper." } }), async () => new Response("", { status: 500 })]) {
      const error = await refusal(downloadRun("csv", RUN, [book(1)], reply));
      expect([error.kind, error.message]).toEqual(["busy", DOWNLOAD_FAILED]);
    }
  });
});
