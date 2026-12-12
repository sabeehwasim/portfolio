import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, onTestFinished, vi } from "vitest";
import { EXPORT_URL } from "@/features/scraper/api";
import { ScraperDemo } from "@/features/scraper/components/ScraperDemo";
import { saveFile } from "@/features/scraper/save";
import type { RunEvent } from "@/features/scraper/types";
import { SHOP, book, bookEvent, done, ndjson, onePage, pageEvent } from "./fixtures";

vi.mock("@/features/scraper/save", () => ({ saveFile: vi.fn() }));

/** The service as the page meets it: a run streamed line by line as the test sends it, and the export. */
function fakeService() {
  const encoder = new TextEncoder();
  let stream: ReadableStreamDefaultController<Uint8Array> | undefined;
  let runSignal: AbortSignal | undefined;
  const exports: { url: string; body: unknown }[] = [];
  const fetchImpl = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.startsWith(EXPORT_URL)) {
      exports.push({ url, body: JSON.parse(String(init?.body)) });
      return new Response("Title\n", {
        headers: { "content-disposition": 'attachment; filename="books-travel_2-2026-12-12.csv"' },
      });
    }
    runSignal = init?.signal ?? undefined;
    const body = new ReadableStream<Uint8Array>({
      start: (controller) => {
        stream = controller;
      },
    });
    runSignal?.addEventListener("abort", () => stream?.error(runSignal?.reason));
    return new Response(body, { headers: { "content-type": "application/x-ndjson" } });
  });
  const open = () => {
    if (!stream) throw new Error("No run has started");
    return stream;
  };
  return {
    fetchImpl,
    exports,
    started: () => waitFor(() => expect(stream).toBeDefined()),
    send: (...events: RunEvent[]) => open().enqueue(encoder.encode(ndjson(events))),
    end: () => open().close(),
    drop: () => open().error(new TypeError("network error")),
    aborted: () => runSignal?.aborted === true,
  };
}

/** Text as the page shows it, leaving out what only screen readers hear. */
const shown = (text: string) => screen.getByText(text, { ignore: "script, style, .sr-only" });
const rows = () => within(screen.getByRole("table")).getAllByRole("row").slice(1);
const announced = () => screen.getByRole("status");

async function startRun(service: ReturnType<typeof fakeService>, choose?: { category: string; pages?: string }) {
  vi.stubGlobal("fetch", service.fetchImpl);
  const user = userEvent.setup();
  render(<ScraperDemo />);
  if (choose) {
    await user.selectOptions(screen.getByLabelText("Category"), choose.category);
    if (choose.pages) await user.selectOptions(screen.getByLabelText("Pages"), choose.pages);
  }
  await user.click(screen.getByRole("button", { name: "Run the scraper" }));
  await service.started();
  return user;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("ScraperDemo", () => {
  it("fills the table as books arrive and says each finished page politely", async () => {
    const service = fakeService();
    await startRun(service, { category: "mystery_3", pages: "2" });
    expect(JSON.parse(String(service.fetchImpl.mock.calls[0][1]?.body))).toEqual({
      category: "mystery_3",
      pages: 2,
      details: true,
    });
    expect(screen.getByRole("button", { name: "Stop" })).toBeInTheDocument();
    expect(screen.getByLabelText("Category")).toBeDisabled();

    service.send(pageEvent(1, 2, 2), bookEvent(1));
    await waitFor(() => expect(rows()).toHaveLength(1));
    // The log isn't a live region: the status says each finished page instead.
    expect(screen.getByRole("list", { name: "Requests" }).closest("[aria-live]")).toBeNull();
    service.send(bookEvent(2), pageEvent(2, 2, 1));
    await waitFor(() => expect(announced()).toHaveTextContent("Page 1 of 2 done: 2 books so far."));

    service.send(bookEvent(3), done(3));
    service.end();
    await waitFor(() => expect(announced()).toHaveTextContent("Done: 3 books, £14.75 to £45.17, 3 in stock."));
    expect(rows().map((row) => within(row).getAllByRole("cell")[0].textContent)).toEqual(["1", "2", "3"]);
    expect(within(rows()[0]).getByRole("link", { name: "Book 1" })).toHaveAttribute("href", book(1).url);
    expect(shown("3 books · £14.75 to £45.17 · 3 in stock")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Run the scraper" })).toBeEnabled();
  });

  it("times the run as the visitor waited for it, not by the service's own count", async () => {
    // A run served from the cache takes the service a few milliseconds; the visitor still waited for the answer.
    const clock = vi.spyOn(performance, "now").mockReturnValue(1000);
    onTestFinished(() => clock.mockRestore());
    const service = fakeService();
    await startRun(service);
    service.send(...onePage(2));
    await waitFor(() => expect(rows()).toHaveLength(2));
    clock.mockReturnValue(3500);
    service.send(done(2, { seconds: 0.01 }));
    service.end();
    await waitFor(() => expect(announced()).toHaveTextContent("Done: 2 books"));
    // Travel has 11 books; this made-up page listed 2.
    expect(shown("Page 1 of 1 · 2 of 11 books · 2.5 s")).toBeInTheDocument();
  });

  it("Stop aborts and keeps what arrived: Stopped after 7 books.", async () => {
    const service = fakeService();
    const user = await startRun(service);
    service.send(...onePage(11).slice(0, 8));
    await waitFor(() => expect(rows()).toHaveLength(7));

    await user.click(screen.getByRole("button", { name: "Stop" }));
    expect(service.aborted()).toBe(true);
    await waitFor(() => expect(announced()).toHaveTextContent("Stopped after 7 books."));
    expect(shown("Stopped after 7 books.")).toBeInTheDocument();
    expect(rows()).toHaveLength(7);
    expect(screen.getByRole("button", { name: "Download Excel" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Download CSV" })).toBeInTheDocument();
  });

  it("offers both downloads after a run", async () => {
    const service = fakeService();
    const user = await startRun(service);
    service.send(...onePage(2), done(2));
    service.end();
    await user.click(await screen.findByRole("button", { name: "Download CSV" }));

    await waitFor(() => expect(saveFile).toHaveBeenCalledWith(expect.any(Blob), "books-travel_2-2026-12-12.csv"));
    expect(service.exports).toEqual([
      {
        url: `${EXPORT_URL}?format=csv`,
        body: {
          run: expect.objectContaining({ site: SHOP, categorySlug: "travel_2", pages: 1, details: true, fromSite: 2 }),
          books: [book(1), book(2)],
        },
      },
    ]);
    expect(screen.getByRole("button", { name: "Download Excel" })).toBeEnabled();
  });

  it("a dropped connection says: The connection dropped after 12 books. Run it again to finish.", async () => {
    const service = fakeService();
    await startRun(service, { category: "mystery_3" });
    service.send(...onePage(12));
    await waitFor(() => expect(rows()).toHaveLength(12));

    service.drop();
    const message = "The connection dropped after 12 books. Run it again to finish.";
    await waitFor(() => expect(announced()).toHaveTextContent(message));
    expect(shown(message)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Run the scraper" })).toBeEnabled();
  });

  it("a run that ends without its summary counts as dropped", async () => {
    const service = fakeService();
    await startRun(service);
    service.send(...onePage(3));
    service.end();
    await waitFor(() =>
      expect(announced()).toHaveTextContent("The connection dropped after 3 books. Run it again to finish."),
    );
  });

  it("a refused run says why and leaves the form ready", async () => {
    const message = "You've run the scraper 6 times this hour. Try again in 12 minutes.";
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ detail: { code: "rate_limited", message } }), { status: 429 })),
    );
    const user = userEvent.setup();
    render(<ScraperDemo />);
    await user.click(screen.getByRole("button", { name: "Run the scraper" }));
    await waitFor(() => expect(announced()).toHaveTextContent(message));
    expect(shown(message)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Run the scraper" })).toBeEnabled();
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("offers as many pages as the category has, up to 5", async () => {
    const user = userEvent.setup();
    render(<ScraperDemo />);
    const pages = () => within(screen.getByLabelText("Pages")).getAllByRole("option").map((option) => option.textContent);
    expect(screen.getByLabelText("Category")).toHaveValue("travel_2");
    expect(pages()).toEqual(["1"]);
    await user.selectOptions(screen.getByLabelText("Category"), "all");
    expect(pages()).toEqual(["1", "2", "3", "4", "5"]);
    await user.selectOptions(screen.getByLabelText("Pages"), "5");
    await user.selectOptions(screen.getByLabelText("Category"), "sequential-art_5");
    expect(pages()).toEqual(["1", "2", "3", "4"]);
    expect(screen.getByLabelText("Pages")).toHaveValue("4");
  });
});
