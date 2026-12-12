"use server";

import { headers } from "next/headers";
import { unstable_rethrow } from "next/navigation";
import { getDb } from "@/db/client";
import { deploymentEnv } from "@/lib/env";
import { findProject } from "@/lib/projects";
import { checkRateLimit, clientIp, hashClientKey, networkKey } from "@/lib/rate-limit";
import { sendAlert } from "./alert";
import { type FormsMode, formsMode } from "./config";
import { SheetsError } from "./google";
import { FORMS_DAILY_LIMIT, FORMS_NETWORK_LIMIT } from "./limits";
import {
  CONDITIONS,
  ITEMS,
  ORDER_MAX_LENGTH,
  QUANTITIES,
  REASONS,
  type ReturnErrors,
  type ReturnField,
  type ReturnRequest,
  WANTS,
  alertText,
  checkReturn,
  newReference,
  sheetRow,
} from "./request";
import { sheetsClient } from "./sheets";
import { standInChat, standInSheet } from "./standins";

/** What the visitor sent, as text the form can show again. */
export type SentValues = Record<ReturnField, string>;

/** The team chat's message, and whether it went. */
export type ReturnAlert =
  | { sent: true; at: string; text: string }
  | { sent: false; text: string; reason: "timeout" | "failed" };

export type ReturnState =
  | { status: "idle" }
  | {
      status: "saved";
      mode: "live" | "test";
      reference: string;
      /** The sheet's own row number; row 1 is the header. */
      row: number;
      /** Rows from other people between the header and this one: counted, never shown. */
      hidden: number;
      cells: string[];
      alert: ReturnAlert;
    }
  | { status: "invalid"; errors: ReturnErrors; values: SentValues }
  | { status: "limited"; message: string; values: SentValues }
  /** Nothing was saved: the demo isn't connected, or the sheet didn't answer. */
  | { status: "closed"; message: string; values: SentValues };

const FIELDS: ReturnField[] = ["order", "item", "quantity", "reason", "condition", "wants"];

const CLOSED = "This demo isn't connected right now.";
const SHEET_FAILED = "The sheet didn't answer, so nothing was saved. Try again.";
const FULL_TODAY = "The demo sheet is full for today. It's cleared every night.";

/**
 * The visitor's entries, for a refused request's form to show again (a page drawn without JavaScript has nothing else
 * to fill it from): the order number as typed, cut to the box's length, and a choice only if the form offers it.
 */
function sentValues(form: FormData): SentValues {
  const text = (name: ReturnField) => {
    const value = form.get(name);
    return typeof value === "string" ? value : "";
  };
  const oneOf = (name: ReturnField, options: readonly string[]) => (options.includes(text(name)) ? text(name) : "");
  return {
    order: text("order").slice(0, ORDER_MAX_LENGTH),
    item: oneOf(
      "item",
      ITEMS.map((item) => item.sku),
    ),
    quantity: oneOf("quantity", QUANTITIES.map(String)),
    reason: oneOf("reason", Object.keys(REASONS)),
    condition: oneOf("condition", Object.keys(CONDITIONS)),
    wants: oneOf("wants", Object.keys(WANTS)),
  };
}

function limitedMessage(retryAfterSeconds: number): string {
  const minutes = Math.max(1, Math.ceil(retryAfterSeconds / 60));
  return `That's a lot of requests from your network. Try again in ${minutes} ${minutes === 1 ? "minute" : "minutes"}.`;
}

const errorName = (error: unknown) => (error instanceof Error ? error.name : typeof error);

type Connected = Exclude<FormsMode, { mode: "closed" }>;

/** Adds the row and says which one it is. A live sheet gets its header checked first, once per server instance. */
async function addRow(mode: Connected, cells: string[]): Promise<number> {
  if (mode.mode === "test") return (await standInSheet.appendRow(cells)).row;
  const sheets = sheetsClient(mode.google);
  await sheets.ensureHeader();
  return (await sheets.appendRow(cells)).row;
}

async function alertTeam(mode: Connected, text: string): Promise<ReturnAlert> {
  const result = mode.mode === "live" ? await sendAlert(mode.webhook, text) : await standInChat.send(text);
  return result.sent ? { sent: true, at: result.at.toISOString(), text } : { sent: false, text, reason: result.reason };
}

/** What a bot that filled the hidden field is told: a save like any other, of a row that was never added. */
function seemsSaved(request: ReturnRequest, mode: "live" | "test"): ReturnState {
  const reference = newReference();
  const now = new Date();
  return {
    status: "saved",
    mode,
    reference,
    row: 2,
    hidden: 0,
    cells: sheetRow(request, reference, now),
    alert: { sent: true, at: now.toISOString(), text: alertText(request, reference) },
  };
}

/**
 * The returns form's action. The fields are checked again here, whatever the browser did; then the hidden field, the
 * connection, five requests an hour per network and 200 a day for everyone. A request that reaches the limits counts,
 * even if the sheet then fails. The row comes first: if it isn't added, nothing else happens, and a chat alert that
 * fails never takes the row back. The answer holds the visitor's own row only.
 */
export async function sendReturn(_previous: ReturnState, form: FormData): Promise<ReturnState> {
  const values = sentValues(form);
  // The form is reachable only where its page is: not in production while the project is hidden.
  if (!findProject("forms", deploymentEnv())) return { status: "closed", message: CLOSED, values };
  const checked = checkReturn(Object.fromEntries(FIELDS.map((name) => [name, form.get(name) ?? undefined])));
  if (!checked.ok) return { status: "invalid", errors: checked.errors, values };
  const request = checked.data;

  const mode = formsMode();
  // People never see this field; bots fill it in. They get the usual answer and nothing is kept or counted.
  if (String(form.get("website") ?? "").trim() !== "") return seemsSaved(request, mode.mode === "live" ? "live" : "test");

  if (mode.mode === "closed") {
    console.error(`Forms demo: closed, because these aren't set: ${mode.missing.join(", ")}`);
    return { status: "closed", message: CLOSED, values };
  }
  const secret = process.env.SESSION_SECRET;
  if (!secret) {
    console.error("Forms demo: SESSION_SECRET isn't set, so requests are refused.");
    return { status: "closed", message: CLOSED, values };
  }
  try {
    const db = getDb();
    const clientKey = hashClientKey(networkKey(clientIp(await headers())), secret);
    const network = await checkRateLimit(db, { ...FORMS_NETWORK_LIMIT, clientKey });
    if (!network.allowed) return { status: "limited", message: limitedMessage(network.retryAfterSeconds), values };
    const everyone = await checkRateLimit(db, FORMS_DAILY_LIMIT);
    if (!everyone.allowed) return { status: "limited", message: FULL_TODAY, values };
  } catch (error) {
    unstable_rethrow(error);
    console.error("Forms demo: a request's rate-limit check failed", errorName(error));
    return { status: "closed", message: CLOSED, values };
  }

  const reference = newReference();
  const cells = sheetRow(request, reference, new Date());
  let row: number;
  try {
    row = await addRow(mode, cells);
  } catch (error) {
    unstable_rethrow(error);
    // The Sheets client has logged Google's status already; anything else is logged by its class name alone.
    if (!(error instanceof SheetsError)) console.error("Forms demo: a request's row couldn't be added", errorName(error));
    return { status: "closed", message: SHEET_FAILED, values };
  }
  const alert = await alertTeam(mode, alertText(request, reference));
  return { status: "saved", mode: mode.mode, reference, row, hidden: Math.max(0, row - 2), cells, alert };
}
