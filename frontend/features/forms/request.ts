import { z } from "zod";
import { CATALOG } from "@/features/dashboard/data/catalog";

/**
 * A Dotwell return request: every field a fixed choice except the order number, which has one shape. There's no
 * free text, so nobody can send words through the form.
 */

// Eight of the shop's products, one from most of its shelves; none with a comma in its own name.
const ITEM_SKUS = [
  "PLN-DAILY-NAVY",
  "NBK-DOT-A5-BLACK",
  "NBK-DOT-A5-CLAY",
  "PEN-GEL-05-BLACK",
  "PEN-FOUNTAIN-TEAL",
  "WSH-MINT",
  "DSK-ORGANISER-OAK",
  "GFT-CLASSIC",
] as const;
export type ItemSku = (typeof ITEM_SKUS)[number];

export const ITEMS: readonly { sku: ItemSku; label: string }[] = ITEM_SKUS.map((sku) => {
  const product = CATALOG.find((entry) => entry.sku === sku);
  if (!product) throw new Error(`${sku} is missing from the catalogue`);
  return { sku, label: `${product.name}, ${product.variant}` };
});

export const REASONS = {
  damaged: "Arrived damaged",
  wrong: "Wrong item sent",
  faulty: "Faulty",
  described: "Not as described",
  late: "Arrived too late",
  mind: "Changed my mind",
} as const;
export type ReasonId = keyof typeof REASONS;

export const CONDITIONS = {
  unopened: "Unopened",
  opened: "Opened, not used",
  used: "Used",
  damaged: "Damaged",
} as const;
export type ConditionId = keyof typeof CONDITIONS;

export const WANTS = {
  refund: "A refund",
  exchange: "An exchange",
  credit: "Store credit",
} as const;
export type WantId = keyof typeof WANTS;

export const QUANTITIES = [1, 2, 3, 4, 5] as const;

/** The order number box takes this much typing: room for spaces and a stray prefix around "DW-10482". */
export const ORDER_MAX_LENGTH = 20;

/** The sheet's first row, A to H. */
export const HEADER = ["Received (UTC)", "Reference", "Order", "Item", "Qty", "Reason", "Condition", "Wants"];

export type ReturnField = "order" | "item" | "quantity" | "reason" | "condition" | "wants";
export type ReturnErrors = Partial<Record<ReturnField, string>>;
export type ReturnRequest = {
  order: string;
  item: ItemSku;
  quantity: number;
  reason: ReasonId;
  condition: ConditionId;
  wants: WantId;
};

export const RETURN_MESSAGES = {
  order: "Enter your order number.",
  orderShape: "Order numbers are DW and five digits, like DW-10482.",
  item: "Choose the item you're returning.",
  quantity: "Choose how many you're returning, from 1 to 5.",
  reason: "Choose a reason for the return.",
  condition: "Choose the item's condition.",
  wants: "Choose a refund, an exchange or store credit.",
} as const;

/**
 * "dw10482", " DW 10482 ", "Dw-10482" and "10482" all become "DW-10482". Anything else is kept as typed, trimmed,
 * so the visitor sees what they wrote next to what's wrong with it.
 */
export function tidyOrder(raw: string): string {
  const compact = raw.toUpperCase().replace(/[\s–—_.#-]/g, "");
  const digits = /^(?:DW)?(\d+)$/.exec(compact)?.[1];
  return digits ? `DW-${digits}` : raw.trim();
}

const choice = <T extends string>(ids: readonly T[], message: string) =>
  z.enum(ids as [T, ...T[]], { error: message });
const keys = <T extends object>(words: T) => Object.keys(words) as (keyof T & string)[];

const FIELDS = {
  order: z
    .string({ error: RETURN_MESSAGES.order })
    .transform(tidyOrder)
    .pipe(z.string().min(1, RETURN_MESSAGES.order).regex(/^DW-\d{5}$/, RETURN_MESSAGES.orderShape)),
  item: choice(ITEM_SKUS, RETURN_MESSAGES.item),
  // A select sends text; a test or a script may send a number. Either way it's one of 1 to 5.
  quantity: z
    .union([z.string(), z.number()], { error: RETURN_MESSAGES.quantity })
    .transform(String)
    .pipe(choice(QUANTITIES.map(String), RETURN_MESSAGES.quantity))
    .transform(Number),
  reason: choice(keys(REASONS), RETURN_MESSAGES.reason),
  condition: choice(keys(CONDITIONS), RETURN_MESSAGES.condition),
  wants: choice(keys(WANTS), RETURN_MESSAGES.wants),
};

const RETURN = z.object(FIELDS);

/** Checks a whole request, in the browser and again on the server. The order number comes back tidied. */
export function checkReturn(
  values: Record<string, unknown>,
): { ok: true; data: ReturnRequest } | { ok: false; errors: ReturnErrors } {
  const result = RETURN.safeParse(values);
  if (result.success) return { ok: true, data: result.data };
  const errors: ReturnErrors = {};
  for (const issue of result.error.issues) {
    const field = issue.path[0] as ReturnField;
    errors[field] ??= issue.message;
  }
  return { ok: false, errors };
}

/** The problem with one field, or null: what the form shows when the visitor leaves it. */
export function checkReturnField(name: ReturnField, value: unknown): string | null {
  const result = FIELDS[name].safeParse(value);
  return result.success ? null : (result.error.issues[0]?.message ?? null);
}

// No 0/O or 1/I, which read alike. 32 characters, so each random byte maps evenly.
const REFERENCE_CHARACTERS = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";

/** "RT-7K2M9Q": the reference the visitor and the team both see. */
export function newReference(
  random: (bytes: Uint8Array) => Uint8Array = (bytes) => crypto.getRandomValues(bytes),
): string {
  const bytes = random(new Uint8Array(6));
  return `RT-${Array.from(bytes, (byte) => REFERENCE_CHARACTERS[byte & 31]).join("")}`;
}

const itemLabel = (sku: ItemSku) => ITEMS.find((item) => item.sku === sku)?.label ?? sku;

/** A–H for the sheet, as text: the received time is "YYYY-MM-DD HH:mm" in UTC. */
export function sheetRow(request: ReturnRequest, reference: string, received: Date): string[] {
  return [
    received.toISOString().slice(0, 16).replace("T", " "),
    reference,
    request.order,
    itemLabel(request.item),
    String(request.quantity),
    REASONS[request.reason],
    CONDITIONS[request.condition],
    WANTS[request.wants],
  ];
}

/** The team chat's one line about a request. */
export function alertText(request: ReturnRequest, reference: string): string {
  const wants = WANTS[request.wants];
  return [
    `Return ${reference}`,
    request.order,
    `${request.quantity} × ${itemLabel(request.item)}`,
    REASONS[request.reason],
    CONDITIONS[request.condition],
    `wants ${wants[0].toLowerCase()}${wants.slice(1)}`,
  ].join(" · ");
}
