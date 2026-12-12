// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Db } from "@/db/client";
import { rateLimits } from "@/db/schema";
import { type ReturnState, sendReturn } from "@/features/forms/actions";
import { SheetsError } from "@/features/forms/google";
import { FORMS_DAILY_LIMIT, FORMS_NETWORK_LIMIT } from "@/features/forms/limits";
import { resetStandIns, standInChat, standInSheet } from "@/features/forms/standins";
import { PROJECTS } from "@/lib/projects";
import { createTestDb } from "../../helpers/test-db";

// The visitor's network, the database, and in live mode Google's sheet and the team chat.
const { current, sheet, chat } = vi.hoisted(() => ({
  current: { db: undefined as Db | undefined, broken: false, ip: "203.0.113.7" },
  sheet: { appendRow: vi.fn(), ensureHeader: vi.fn(), clearRows: vi.fn() },
  chat: { sendAlert: vi.fn() },
}));

vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "x-forwarded-for": current.ip }),
}));
vi.mock("@/db/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/db/client")>()),
  getDb: () => {
    if (current.broken) throw new Error("connection refused");
    return current.db;
  },
}));
vi.mock("@/features/forms/google", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/features/forms/google")>()),
  createSheetsClient: () => sheet,
}));
vi.mock("@/features/forms/alert", () => ({ sendAlert: chat.sendAlert }));

type Saved = Extract<ReturnState, { status: "saved" }>;

const IDLE: ReturnState = { status: "idle" };
const SENT = {
  order: "dw 10482",
  item: "NBK-DOT-A5-BLACK",
  quantity: "1",
  reason: "damaged",
  condition: "damaged",
  wants: "refund",
};
const SAM = {
  order: "DW-20517",
  item: "PEN-GEL-05-BLACK",
  quantity: "3",
  reason: "wrong",
  condition: "unopened",
  wants: "exchange",
};
const LIVE = {
  GOOGLE_SERVICE_ACCOUNT_EMAIL: "returns-bot@dotwell-demo.iam.gserviceaccount.com",
  GOOGLE_PRIVATE_KEY: "-----BEGIN PRIVATE KEY-----\\nMIIBVQIBADANBgkq\\n-----END PRIVATE KEY-----\\n",
  FORMS_SHEET_ID: "1a2B3c4D5e6F7g8H9i0J",
  FORMS_ALERT_WEBHOOK_URL: "https://discord.com/api/webhooks/1234567890/hook-secret-value",
};
const FORMS_VARIABLES = [...Object.keys(LIVE), "FORMS_SHEET_TAB"];

const SHEET_FAILED = "The sheet didn't answer, so nothing was saved. Try again.";
const CLOSED = "This demo isn't connected right now.";

function form(values: Record<string, string>): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries(values)) data.set(name, value);
  return data;
}

function goLive() {
  for (const [name, value] of Object.entries(LIVE)) vi.stubEnv(name, value);
}

async function saved(values: Record<string, string>): Promise<Saved> {
  const answer = await sendReturn(IDLE, form(values));
  expect(answer.status).toBe("saved");
  return answer as Saved;
}

const counts = async () =>
  Object.fromEntries(
    (await db.select().from(rateLimits)).map((row) => [row.key.startsWith("forms-request:all") ? "all" : "network", row.count]),
  );

let db: Db;

beforeEach(async () => {
  db = await createTestDb();
  current.db = db;
  current.broken = false;
  current.ip = "203.0.113.7";
  resetStandIns();
  sheet.appendRow.mockReset();
  sheet.ensureHeader.mockReset().mockResolvedValue(undefined);
  chat.sendAlert.mockReset();
  vi.stubEnv("SESSION_SECRET", "e2e-only-secret");
  vi.stubEnv("VERCEL_ENV", "preview");
  for (const name of FORMS_VARIABLES) vi.stubEnv(name, "");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("sending a return request", () => {
  it("saves to the stand-in sheet in test mode and sends the stand-in alert", async () => {
    const first = await saved(SENT);
    expect(first.reference).toMatch(/^RT-[2-9A-HJ-NP-Z]{6}$/);
    expect(first).toEqual({
      status: "saved",
      mode: "test",
      reference: first.reference,
      row: 2,
      hidden: 0,
      cells: [
        expect.stringMatching(/^\d{4}-\d\d-\d\d \d\d:\d\d$/),
        first.reference,
        "DW-10482",
        "Dot Grid Notebook A5, Black",
        "1",
        "Arrived damaged",
        "Damaged",
        "A refund",
      ],
      alert: {
        sent: true,
        at: expect.stringMatching(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/),
        text: `Return ${first.reference} · DW-10482 · 1 × Dot Grid Notebook A5, Black · Arrived damaged · Damaged · wants a refund`,
      },
    });
    expect(standInSheet.rows()).toEqual([first.cells]);
    expect(standInChat.messages()).toEqual([first.alert.text]);

    current.ip = "198.51.100.23";
    const second = await saved(SAM);
    expect(second).toMatchObject({ mode: "test", row: 3, hidden: 1 });
    expect(second.cells.slice(2)).toEqual(["DW-20517", "Gel Pen 0.5, Black", "3", "Wrong item sent", "Unopened", "An exchange"]);
    // The first visitor's row is counted, never shown.
    expect(JSON.stringify(second)).not.toContain("DW-10482");
    expect(JSON.stringify(second)).not.toContain(first.reference);
    expect(chat.sendAlert).not.toHaveBeenCalled();
  });

  it("invalid fields come back with the values kept and count nothing", async () => {
    const sent = { ...SENT, order: `  dw10482x${"9".repeat(30)}`, item: "toString", quantity: "9", wants: "" };
    const data = form(sent);
    data.delete("condition");
    expect(await sendReturn(IDLE, data)).toEqual({
      status: "invalid",
      errors: {
        order: "Order numbers are DW and five digits, like DW-10482.",
        item: "Choose the item you're returning.",
        quantity: "Choose how many you're returning, from 1 to 5.",
        condition: "Choose the item's condition.",
        wants: "Choose a refund, an exchange or store credit.",
      },
      values: { order: sent.order.slice(0, 20), item: "", quantity: "", reason: "damaged", condition: "", wants: "" },
    });
    expect(await db.select().from(rateLimits)).toEqual([]);
    expect(standInSheet.rows()).toEqual([]);
  });

  it("a honeypot is answered like a save and stores nothing", async () => {
    const answer = await saved({ ...SENT, website: "https://spam.example" });
    expect(answer).toEqual({
      status: "saved",
      mode: "test",
      reference: expect.stringMatching(/^RT-[2-9A-HJ-NP-Z]{6}$/),
      row: 2,
      hidden: 0,
      cells: expect.arrayContaining(["DW-10482", "Dot Grid Notebook A5, Black"]),
      alert: { sent: true, at: expect.any(String), text: expect.stringMatching(/^Return RT-/) },
    });
    expect(answer.cells).toHaveLength(8);
    expect(standInSheet.rows()).toEqual([]);
    expect(standInChat.messages()).toEqual([]);
    expect(await db.select().from(rateLimits)).toEqual([]);
  });

  it("the sixth request from one network in an hour is turned away: That's a lot of requests from your network. Try again in N minutes.", async () => {
    expect(FORMS_NETWORK_LIMIT).toEqual({ action: "forms-request", limit: 5, windowSeconds: 3600 });
    for (let n = 1; n <= 5; n++) await saved(SENT);
    const sixth = await sendReturn(IDLE, form(SAM));
    expect(sixth).toEqual({ status: "limited", message: expect.any(String), values: SAM });
    expect((sixth as { message: string }).message).toMatch(
      /^That's a lot of requests from your network\. Try again in \d+ minutes?\.$/,
    );
    expect(standInSheet.rows()).toHaveLength(5);
    // A request turned away by its network's limit isn't counted against the day's.
    expect(await counts()).toEqual({ network: 6, all: 5 });

    // Another network isn't held up by this one.
    current.ip = "198.51.100.23";
    expect(await saved(SAM)).toMatchObject({ row: 7 });
  });

  it("the 201st request of the UTC day is turned away: The demo sheet is full for today. It's cleared every night.", async () => {
    expect(FORMS_DAILY_LIMIT).toEqual({ action: "forms-request", clientKey: "all", limit: 200, windowSeconds: 86_400 });
    const now = new Date();
    const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    // 199 requests from other networks earlier today.
    await db.insert(rateLimits).values({ key: "forms-request:all", windowStart: today, count: 199 });

    await saved(SENT);
    current.ip = "198.51.100.23";
    expect(await sendReturn(IDLE, form(SAM))).toEqual({
      status: "limited",
      message: "The demo sheet is full for today. It's cleared every night.",
      values: SAM,
    });
    expect(standInSheet.rows()).toHaveLength(1);
  });

  it.each([
    ["the row", () => sheet.appendRow.mockRejectedValue(new SheetsError(0))],
    ["the header check", () => sheet.ensureHeader.mockRejectedValue(new SheetsError(403))],
  ])("the sheet failing saves nothing and says: The sheet didn't answer, so nothing was saved. Try again. (%s)", async (_, breakIt) => {
    goLive();
    breakIt();
    expect(await sendReturn(IDLE, form(SENT))).toEqual({ status: "closed", message: SHEET_FAILED, values: SENT });
    expect(chat.sendAlert).not.toHaveBeenCalled();
    // It reached the limits, so it counts.
    expect(await counts()).toEqual({ network: 1, all: 1 });
  });

  it("a live request checks the header, adds the row and posts the alert to the chat", async () => {
    goLive();
    sheet.appendRow.mockResolvedValue({ row: 14 });
    chat.sendAlert.mockResolvedValue({ sent: true, at: new Date("2026-12-12T17:42:05Z") });
    const answer = await saved(SENT);
    expect(answer).toMatchObject({ mode: "live", row: 14, hidden: 12 });
    expect(sheet.ensureHeader).toHaveBeenCalledBefore(sheet.appendRow);
    expect(sheet.appendRow).toHaveBeenCalledWith(answer.cells);
    expect(chat.sendAlert).toHaveBeenCalledWith(LIVE.FORMS_ALERT_WEBHOOK_URL, answer.alert.text);
    expect(answer.alert).toEqual({ sent: true, at: "2026-12-12T17:42:05.000Z", text: answer.alert.text });
    expect(standInSheet.rows()).toEqual([]);
  });

  it("the alert failing keeps the row: Row saved. Team chat: not sent, the chat didn't answer in time.", async () => {
    goLive();
    sheet.appendRow.mockResolvedValue({ row: 14 });
    chat.sendAlert.mockResolvedValue({ sent: false, reason: "timeout" });
    const answer = await saved(SENT);
    expect(answer).toMatchObject({ mode: "live", row: 14, hidden: 12 });
    expect(answer.alert).toEqual({
      sent: false,
      reason: "timeout",
      text: `Return ${answer.reference} · DW-10482 · 1 × Dot Grid Notebook A5, Black · Arrived damaged · Damaged · wants a refund`,
    });
    expect(sheet.appendRow).toHaveBeenCalledTimes(1);
  });

  it("closed when only some variables are set, logging the missing names and never a value", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubEnv("GOOGLE_SERVICE_ACCOUNT_EMAIL", LIVE.GOOGLE_SERVICE_ACCOUNT_EMAIL);
    vi.stubEnv("FORMS_SHEET_ID", LIVE.FORMS_SHEET_ID);
    vi.stubEnv("FORMS_SHEET_TAB", "Returns 2026");
    expect(await sendReturn(IDLE, form(SENT))).toEqual({ status: "closed", message: CLOSED, values: SENT });
    expect(log).toHaveBeenCalledTimes(1);
    const logged = JSON.stringify(log.mock.calls);
    expect(logged).toContain("GOOGLE_PRIVATE_KEY, FORMS_ALERT_WEBHOOK_URL");
    for (const value of [LIVE.GOOGLE_SERVICE_ACCOUNT_EMAIL, LIVE.FORMS_SHEET_ID, "Returns 2026", "10482"]) {
      expect(logged).not.toContain(value);
    }
    expect(await db.select().from(rateLimits)).toEqual([]);
    expect(standInSheet.rows()).toEqual([]);
  });

  it("closed in production while the project is hidden, even with everything set", async () => {
    expect(PROJECTS.find((project) => project.slug === "forms")?.status).toBe("hidden");
    goLive();
    vi.stubEnv("VERCEL_ENV", "production");
    expect(await sendReturn(IDLE, form(SENT))).toEqual({ status: "closed", message: CLOSED, values: SENT });
    expect(sheet.ensureHeader).not.toHaveBeenCalled();
    expect(sheet.appendRow).not.toHaveBeenCalled();
    expect(chat.sendAlert).not.toHaveBeenCalled();
    expect(await db.select().from(rateLimits)).toEqual([]);
  });

  it.each([
    ["in production with nothing set", () => vi.stubEnv("VERCEL_ENV", "production")],
    ["without a session secret", () => vi.stubEnv("SESSION_SECRET", "")],
    [
      "when the database fails",
      () => {
        current.broken = true;
      },
    ],
  ])("closed %s", async (_, breakIt) => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    breakIt();
    expect(await sendReturn(IDLE, form(SENT))).toEqual({ status: "closed", message: CLOSED, values: SENT });
    expect(standInSheet.rows()).toEqual([]);
    expect(JSON.stringify(log.mock.calls)).not.toContain("10482");
  });
});
