import { STATUS_LABELS } from "../copy";
import type { InventoryExportRow } from "../queries/inventory";
import type { OrderExportRow } from "../queries/orders";
import { storeDate, storeDateTime } from "../time";

const BYTE_ORDER_MARK = "﻿";

/** Text a spreadsheet would run as a formula: it starts with one of these. */
const FORMULA_START = /^[=+\-@\t\r]/;

/** Characters that make a cell need quotes, under RFC 4180. */
const NEEDS_QUOTES = /[",\r\n]/;

function cell(value: string | number): string {
  if (typeof value === "number") return String(value);
  const text = FORMULA_START.test(value) ? `'${value}` : value;
  return NEEDS_QUOTES.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

/**
 * A CSV file as spreadsheets read it: a UTF-8 byte order mark (so Excel reads accents), CRLF line ends and
 * RFC 4180 quoting. Text that would start a formula gets a leading apostrophe; numbers are written as they are.
 */
export function toCsv(header: string[], rows: (string | number)[][]): string {
  return BYTE_ORDER_MARK + [header, ...rows].map((row) => `${row.map(cell).join(",")}\r\n`).join("");
}

/** The orders export: one line per order, placed in New York time, totals in dollars, statuses as shown. */
export function ordersCsv(rows: OrderExportRow[]): string {
  return toCsv(
    ["order", "placed", "customer", "city", "items", "total", "status", "ship_by"],
    rows.map((row) => [
      row.number,
      storeDateTime(row.placedAt),
      row.customerName,
      row.shipCity,
      row.itemCount,
      (row.totalCents / 100).toFixed(2),
      STATUS_LABELS[row.status],
      row.shipBy,
    ]),
  );
}

/**
 * The inventory export, in the import's columns and with prices in dollars as the import reads them, so a file
 * can be changed in a spreadsheet and imported back.
 */
export function inventoryCsv(rows: InventoryExportRow[]): string {
  return toCsv(
    ["sku", "name", "variant", "category", "colour", "price", "stock", "reorder_point"],
    rows.map((row) => [
      row.sku,
      row.name,
      row.variant,
      row.category,
      row.colour,
      (row.priceCents / 100).toFixed(2),
      row.stock,
      row.reorderPoint,
    ]),
  );
}

/** "dotwell-orders-2026-12-11.csv", dated by the store's day. */
export function csvFilename(kind: "orders" | "inventory", now: Date): string {
  return `dotwell-${kind}-${storeDate(now)}.csv`;
}
