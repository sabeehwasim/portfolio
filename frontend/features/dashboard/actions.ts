"use server";

import { refresh } from "next/cache";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { type Db, getDb } from "@/db/client";
import { deploymentEnv } from "@/lib/env";
import { type ActionResult, openCopy, resetCopy, runInCopy } from "./copies";
import { STATUS_LABELS } from "./copy";
import { bulkStatusInput, productNumberInput, restockInput, statusInput } from "./inputs";
import { visitorKey } from "./limits";
import { restockProduct, setOrderStatus, setOrdersStatus, updateProductNumber } from "./mutations";
import { DEMO_COOKIE, demoCookieOptions, sessionSecret, signSandboxId, verifySandboxCookie } from "./session";

/** What the start, expired and reset forms show: nothing yet, or the busy message. */
export type OpenState = { status: "idle" } | { status: "busy" };

// Server actions are public POST endpoints: each one checks its input, the cookie, the limits and the storage
// itself. The open and reset actions take no arguments, which still fits the (previous state, form data) call
// that useActionState makes.

/** Opens the visitor's live copy, or makes one, then shows Today. Busy when the limits or storage say no. */
export async function openDemoAction(): Promise<OpenState> {
  return switchCopy(openCopy);
}

/** Swaps the visitor's copy for a fresh one, under the same hourly limit as opening. */
export async function resetDemoAction(): Promise<OpenState> {
  return switchCopy(resetCopy);
}

async function switchCopy(make: typeof openCopy): Promise<OpenState> {
  const jar = await cookies();
  const secret = sessionSecret();
  const result = await make(getDb(), {
    currentId: verifySandboxCookie(jar.get(DEMO_COOKIE)?.value, secret),
    visitorKey: visitorKey(await headers(), secret),
    now: new Date(),
  });
  if (result.status === "busy") return { status: "busy" };
  jar.set(DEMO_COOKIE, signSandboxId(result.sandboxId, secret), demoCookieOptions(deploymentEnv()));
  redirect("/dashboard/demo");
}

/** Moves one order to a status, such as "Mark packed" on Today. */
export async function setStatusAction(_previous: ActionResult | null, form: FormData): Promise<ActionResult> {
  const input = statusInput.safeParse({ orderId: form.get("orderId"), status: form.get("status") });
  if (!input.success) return { status: "invalid", message: "Choose an order and a status." };
  const { orderId, status } = input.data;
  return changeCopy(async (db, sandboxId, now) => {
    const order = await setOrderStatus(db, sandboxId, orderId, status, now);
    if (!order) return { status: "invalid", message: "That order isn't in your demo copy." };
    return { status: "ok", message: `Order #${order.number} marked ${STATUS_LABELS[status].toLowerCase()}` };
  });
}

/** Moves the ticked orders to packed or shipped, from the selection bar on the orders page. */
export async function bulkStatusAction(_previous: ActionResult | null, form: FormData): Promise<ActionResult> {
  const input = bulkStatusInput.safeParse({ orderIds: form.getAll("orderId"), status: form.get("status") });
  if (!input.success) {
    // Only the count has words a visitor can act on; anything else is a hand-made request.
    const [issue] = input.error.issues;
    const aboutCount = issue.path.length === 1 && issue.path[0] === "orderIds";
    return { status: "invalid", message: aboutCount ? issue.message : "Choose orders and a status." };
  }
  const { orderIds, status } = input.data;
  return changeCopy(async (db, sandboxId, now) => {
    const found = await setOrdersStatus(db, sandboxId, orderIds, status, now);
    if (found === 0) return { status: "invalid", message: "Those orders aren't in your demo copy." };
    const label = STATUS_LABELS[status].toLowerCase();
    return { status: "ok", message: `${found} ${found === 1 ? "order" : "orders"} marked ${label}` };
  });
}

/** Adds units to one product's stock. */
export async function restockAction(_previous: ActionResult | null, form: FormData): Promise<ActionResult> {
  const input = restockInput.safeParse({ productId: form.get("productId"), units: form.get("units") });
  if (!input.success) return { status: "invalid", message: input.error.issues[0].message };
  const { productId, units } = input.data;
  return changeCopy(async (db, sandboxId) => {
    const product = await restockProduct(db, sandboxId, productId, units);
    if (!product) return { status: "invalid", message: "That product isn't in your demo copy." };
    return { status: "ok", message: `${product.name}, ${product.variant} restocked to ${product.stock}` };
  });
}

/** Sets one product's stock or reorder point, from the inventory table. */
export async function updateProductAction(_previous: ActionResult | null, form: FormData): Promise<ActionResult> {
  const input = productNumberInput.safeParse({
    productId: form.get("productId"),
    field: form.get("field"),
    value: form.get("value"),
  });
  if (!input.success) {
    // Only the number has words a visitor can act on; anything else is a hand-made request.
    const [issue] = input.error.issues;
    return { status: "invalid", message: issue.path[0] === "value" ? issue.message : "Choose a product and a number." };
  }
  const { productId, field, value } = input.data;
  return changeCopy(async (db, sandboxId) => {
    const product = await updateProductNumber(db, sandboxId, productId, field, value);
    if (!product) return { status: "invalid", message: "That product isn't in your demo copy." };
    const what = field === "stock" ? "Stock" : "Reorder point";
    return { status: "ok", message: `${what} for ${product.name}, ${product.variant} set to ${value}` };
  });
}

/** Runs a change in the visitor's copy under the hourly change limit, and redraws the page after it. */
async function changeCopy(
  change: (db: Db, sandboxId: string, now: Date) => Promise<ActionResult>,
): Promise<ActionResult> {
  const db = getDb();
  const sandboxId = verifySandboxCookie((await cookies()).get(DEMO_COOKIE)?.value, sessionSecret());
  const now = new Date();
  const result = await runInCopy(db, { sandboxId, now, limit: "change" }, (id) => change(db, id, now));
  if (result.status === "ok") refresh();
  return result;
}
