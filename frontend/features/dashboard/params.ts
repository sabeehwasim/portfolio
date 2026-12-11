import { ORDER_STATUSES, type OrderStatus } from "@/db/schema/order-statuses";

export const PLACED_FILTERS = ["today", "7d", "30d", "all"] as const;
export type PlacedFilter = (typeof PLACED_FILTERS)[number];

export const ORDER_SORTS = ["newest", "oldest", "total", "ship-by"] as const;
export type OrderSort = (typeof ORDER_SORTS)[number];

/** Everything about the orders list that lives in its URL. */
export type OrderParams = { q: string; statuses: OrderStatus[]; placed: PlacedFilter; sort: OrderSort; page: number };

/** A page's search params as Next.js gives them. */
export type SearchParams = Record<string, string | string[] | undefined>;

/** The list as it first opens: every order, newest first. */
export const ORDER_DEFAULTS: OrderParams = { q: "", statuses: [], placed: "all", sort: "newest", page: 1 };
const MAX_QUERY = 100;

/**
 * Reads the orders list's URL. Anything unknown or malformed, as in a hand-edited or stale link, quietly
 * becomes the default; the page number is clamped to the last page later, once the count is known.
 */
export function parseOrderParams(sp: SearchParams): OrderParams {
  const statuses = values(sp.status);
  return {
    q: trimmed(first(sp.q)),
    statuses: ORDER_STATUSES.filter((status) => statuses.includes(status)),
    placed: oneOf(PLACED_FILTERS, first(sp.placed)) ?? ORDER_DEFAULTS.placed,
    sort: oneOf(ORDER_SORTS, first(sp.sort)) ?? ORDER_DEFAULTS.sort,
    page: positiveWholeNumber(first(sp.page)) ?? ORDER_DEFAULTS.page,
  };
}

/**
 * The search string for `params` with `change` applied, such as "?status=packed&page=3", or "" when
 * everything is the default. Defaults are left out, and statuses keep their usual order.
 */
export function orderSearch(params: OrderParams, change: Partial<OrderParams> = {}): string {
  const next = { ...params, ...change };
  const search = new URLSearchParams();
  if (next.q) search.set("q", next.q);
  for (const status of ORDER_STATUSES) if (next.statuses.includes(status)) search.append("status", status);
  if (next.placed !== ORDER_DEFAULTS.placed) search.set("placed", next.placed);
  if (next.sort !== ORDER_DEFAULTS.sort) search.set("sort", next.sort);
  if (next.page !== ORDER_DEFAULTS.page) search.set("page", String(next.page));
  const text = search.toString();
  return text ? `?${text}` : "";
}

/** The orders page's address for `params` with `change` applied. */
export function ordersHref(params: OrderParams, change: Partial<OrderParams> = {}): string {
  return `/dashboard/demo/orders${orderSearch(params, change)}`;
}

/** The list with every filter cleared, back on the first page. The sort stays, as it hides nothing. */
export function withoutFilters(params: OrderParams): OrderParams {
  return { ...ORDER_DEFAULTS, sort: params.sort };
}

/** The number in an order's address (`/dashboard/demo/orders/10482`): 1 to 9 digits, or null for anything else. */
export function parseOrderNumber(raw: string): number | null {
  return /^\d{1,9}$/.test(raw) ? Number(raw) : null;
}

/** The browser's search params in the shape Next.js gives a page, so `parseOrderParams` reads both. */
export function searchParamsOf(search: URLSearchParams): SearchParams {
  const record: Record<string, string[]> = {};
  for (const [key, value] of search) (record[key] ??= []).push(value);
  return record;
}

/** True when anything narrows the list, so "Clear filters" has something to clear. */
export function hasOrderFilters(params: OrderParams): boolean {
  return params.q !== "" || params.statuses.length > 0 || params.placed !== ORDER_DEFAULTS.placed;
}

export const INVENTORY_SORTS = ["cover", "stock", "name"] as const;
export type InventorySort = (typeof INVENTORY_SORTS)[number];

/** Everything about the inventory list that lives in its URL. */
export type InventoryParams = { q: string; category: string | null; lowOnly: boolean; sort: InventorySort };

/** The list as it first opens: every product, soonest to sell out first. */
export const INVENTORY_DEFAULTS: InventoryParams = { q: "", category: null, lowOnly: false, sort: "cover" };

/**
 * Reads the inventory list's URL the way `parseOrderParams` reads the orders list's. Only `low=1` turns on
 * "Running low only". The category isn't checked against the copy's here: one the copy doesn't have, as in a
 * link from another copy, matches nothing.
 */
export function parseInventoryParams(sp: SearchParams): InventoryParams {
  return {
    q: trimmed(first(sp.q)),
    category: trimmed(first(sp.category)) || null,
    lowOnly: first(sp.low) === "1",
    sort: oneOf(INVENTORY_SORTS, first(sp.sort)) ?? INVENTORY_DEFAULTS.sort,
  };
}

/** The search string for `params` with `change` applied, such as "?category=Pens&low=1", or "" for the defaults. */
export function inventorySearch(params: InventoryParams, change: Partial<InventoryParams> = {}): string {
  const next = { ...params, ...change };
  const search = new URLSearchParams();
  if (next.q) search.set("q", next.q);
  if (next.category) search.set("category", next.category);
  if (next.lowOnly) search.set("low", "1");
  if (next.sort !== INVENTORY_DEFAULTS.sort) search.set("sort", next.sort);
  const text = search.toString();
  return text ? `?${text}` : "";
}

/** The inventory page's address for `params` with `change` applied. */
export function inventoryHref(params: InventoryParams, change: Partial<InventoryParams> = {}): string {
  return `/dashboard/demo/inventory${inventorySearch(params, change)}`;
}

/** The list with every filter cleared. The sort stays, as it hides nothing. */
export function withoutInventoryFilters(params: InventoryParams): InventoryParams {
  return { ...INVENTORY_DEFAULTS, sort: params.sort };
}

/** True when anything narrows the list, so "Clear filters" has something to clear. */
export function hasInventoryFilters(params: InventoryParams): boolean {
  return params.q !== "" || params.category !== null || params.lowOnly;
}

/** Reports cover the last 7 days unless the URL asks for 30 (`?period=30`); anything else means 7. */
export function parseReportDays(sp: SearchParams): 7 | 30 {
  return first(sp.period) === "30" ? 30 : 7;
}

/** The Reports page for a period. 7 days is the default, so it needs no parameter. */
export function reportsHref(days: 7 | 30): string {
  return days === 30 ? "/dashboard/demo/reports?period=30" : "/dashboard/demo/reports";
}

/** Text from the URL without outer spaces, cut to a length a search box would hold. */
function trimmed(value: string | undefined): string {
  return (value ?? "").trim().slice(0, MAX_QUERY).trim();
}

function values(value: string | string[] | undefined): string[] {
  if (value === undefined) return [];
  return Array.isArray(value) ? value : [value];
}

function first(value: string | string[] | undefined): string | undefined {
  return values(value)[0];
}

function oneOf<T extends string>(allowed: readonly T[], value: string | undefined): T | undefined {
  return allowed.find((option) => option === value);
}

function positiveWholeNumber(value: string | undefined): number | undefined {
  if (!value || !/^\d+$/.test(value)) return undefined;
  const number = Number(value);
  return Number.isSafeInteger(number) && number >= 1 ? number : undefined;
}
