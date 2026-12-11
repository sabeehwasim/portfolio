import { and, asc, eq, ilike, lte, or, type SQL } from "drizzle-orm";
import type { Db } from "@/db/client";
import { products } from "@/db/schema";
import type { ProductSnapshot } from "../csv/import";
import { daysOfCover, SALES_WINDOW_MS, soonestToSellOut, stockState } from "../metrics";
import type { InventoryParams, InventorySort } from "../params";
import { containsPattern } from "./like";
import { unitsSoldByProduct } from "./today";

export type InventoryRow = {
  id: number;
  sku: string;
  name: string;
  variant: string;
  category: string;
  colour: string;
  priceCents: number;
  stock: number;
  reorderPoint: number;
  /** Days of stock left at the last 14 days' pace, or null when nothing sold. */
  daysOfCover: number | null;
  state: "ok" | "low" | "out";
};

/** The products that match, in the list's order, and every category in the copy for the category menu. */
export type InventoryList = { rows: InventoryRow[]; categories: string[] };

/** What the CSV export writes for each product: the import's columns. */
export type InventoryExportRow = Pick<
  InventoryRow,
  "sku" | "name" | "variant" | "category" | "colour" | "priceCents" | "stock" | "reorderPoint"
>;

/** Names in the order a person reads them, whatever their case. */
const byText = new Intl.Collator("en-US").compare;

function byName(a: InventoryRow, b: InventoryRow): number {
  return byText(a.name, b.name) || byText(a.variant, b.variant) || a.id - b.id;
}

/** Days left depend on each product's sales, so every sort is done here, after they are counted. */
const ORDERINGS: Record<InventorySort, (a: InventoryRow, b: InventoryRow) => number> = {
  cover: soonestToSellOut,
  stock: (a, b) => a.stock - b.stock || byName(a, b),
  name: byName,
};

/** Every product in one copy that passes the filters, with its days of stock left and state, as of `now`. */
export async function listInventory(db: Db, sandboxId: string, params: InventoryParams, now: Date): Promise<InventoryList> {
  const [found, categories, sold] = await Promise.all([
    db
      .select({
        id: products.id,
        sku: products.sku,
        name: products.name,
        variant: products.variant,
        category: products.category,
        colour: products.colour,
        priceCents: products.priceCents,
        stock: products.stock,
        reorderPoint: products.reorderPoint,
      })
      .from(products)
      .where(matching(sandboxId, params)),
    db.selectDistinct({ category: products.category }).from(products).where(eq(products.sandboxId, sandboxId)),
    unitsSoldByProduct(db, sandboxId, new Date(now.getTime() - SALES_WINDOW_MS)),
  ]);
  const rows = found
    .map((product) => ({
      ...product,
      daysOfCover: daysOfCover(product.stock, sold.get(product.id) ?? 0),
      state: stockState(product),
    }))
    .sort(ORDERINGS[params.sort]);
  return { rows, categories: categories.map((row) => row.category).sort(byText) };
}

/**
 * The products in one copy in the category, running low if asked, and whose name, variant or SKU contains the
 * search. Case is ignored, and %, _ and \ match themselves.
 */
function matching(sandboxId: string, params: InventoryParams): SQL | undefined {
  const filters: (SQL | undefined)[] = [eq(products.sandboxId, sandboxId)];
  if (params.category !== null) filters.push(eq(products.category, params.category));
  if (params.lowOnly) filters.push(lte(products.stock, products.reorderPoint));
  if (params.q) {
    const pattern = containsPattern(params.q);
    filters.push(or(ilike(products.name, pattern), ilike(products.variant, pattern), ilike(products.sku, pattern)));
  }
  return and(...filters);
}

/** Every product in one copy, as an import compares against it. */
export async function productsForImport(db: Db, sandboxId: string): Promise<ProductSnapshot[]> {
  return db
    .select({
      id: products.id,
      sku: products.sku,
      name: products.name,
      variant: products.variant,
      stock: products.stock,
      reorderPoint: products.reorderPoint,
      priceCents: products.priceCents,
    })
    .from(products)
    .where(eq(products.sandboxId, sandboxId))
    .orderBy(asc(products.id));
}
