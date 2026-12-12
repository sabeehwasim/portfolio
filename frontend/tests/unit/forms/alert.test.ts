// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { sendAlert } from "@/features/forms/alert";

const HOOK = "https://discord.com/api/webhooks/123/the-webhook-token";
const AT = new Date("2026-12-12T17:42:00Z");
const TEXT =
  "Return RT-7K2M9Q · DW-10482 · 1 × Dot Grid Notebook A5, Black · Arrived damaged · Damaged · wants a refund";

afterEach(() => {
  vi.restoreAllMocks();
});

/** Everything written to the console while a test runs. */
function consoleOutput() {
  const lines: string[] = [];
  for (const level of ["log", "info", "warn", "error"] as const) {
    vi.spyOn(console, level).mockImplementation((...args: unknown[]) => {
      lines.push(args.map(String).join(" "));
    });
  }
  return () => lines.join("\n");
}

describe("sendAlert", () => {
  it("posts with wait=true and mentions off", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () => Response.json({ id: "1" }));

    expect(await sendAlert(HOOK, TEXT, { fetchImpl, now: () => AT })).toEqual({ sent: true, at: AT });
    const [input, init] = fetchImpl.mock.calls[0];
    expect(String(input)).toBe(`${HOOK}?wait=true`);
    expect(init?.method).toBe("POST");
    expect(new Headers(init?.headers).get("content-type")).toBe("application/json");
    // Nobody is pinged, whatever the text says.
    expect(JSON.parse(String(init?.body))).toEqual({ content: TEXT, allowed_mentions: { parse: [] } });
  });

  it("gives up after 5 seconds", async () => {
    const output = consoleOutput();
    const timer = new AbortController();
    const timeout = vi.spyOn(AbortSignal, "timeout").mockReturnValue(timer.signal);
    const fetchImpl = vi.fn<typeof fetch>(
      (input, init) =>
        new Promise((resolve, reject) => {
          init?.signal?.addEventListener("abort", () => reject(init.signal?.reason));
        }),
    );

    const sending = sendAlert(HOOK, TEXT, { fetchImpl });
    await vi.waitFor(() => expect(fetchImpl).toHaveBeenCalled());
    timer.abort(new DOMException("The operation timed out.", "TimeoutError"));
    expect(await sending).toEqual({ sent: false, reason: "timeout" });
    expect(timeout).toHaveBeenCalledWith(5000);
    expect(output()).not.toContain("the-webhook-token");
  });

  it("a non-2xx is failed", async () => {
    const output = consoleOutput();
    const fetchImpl = vi.fn<typeof fetch>(async () => Response.json({ message: "Unknown Webhook" }, { status: 404 }));

    expect(await sendAlert(HOOK, TEXT, { fetchImpl })).toEqual({ sent: false, reason: "failed" });
    expect(output()).toContain("404");
    expect(output()).not.toContain("the-webhook-token");
    expect(output()).not.toContain("Unknown Webhook");
  });

  it("a network failure or an address that isn't one is failed", async () => {
    const output = consoleOutput();
    const fetchImpl = vi.fn<typeof fetch>(async () => {
      throw new TypeError("fetch failed");
    });

    expect(await sendAlert(HOOK, TEXT, { fetchImpl })).toEqual({ sent: false, reason: "failed" });
    expect(await sendAlert("not a web address", TEXT, { fetchImpl })).toEqual({ sent: false, reason: "failed" });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(output()).not.toContain("the-webhook-token");
  });
});
