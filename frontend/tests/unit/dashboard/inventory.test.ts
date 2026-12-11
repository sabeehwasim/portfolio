// @vitest-environment node
import { and, eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/db/client";
import { products } from "@/db/schema";
import { daysOfCover, SALES_WINDOW_MS } from "@/features/dashboard/metrics";
import { updateProductNumber } from "@/features/dashboard/mutations";
import { type InventoryParams, parseInventoryParams } from "@/features/dashboard/params";
import { type InventoryRow, listInventory } from "@/features/dashboard/queries/inventory";
import { unitsSoldByProduct } from "@/features/dashboard/queries/today";
import { createSandbox } from "@/features/dashboard/sandbox";
import { createTestDb } from "../../helpers/test-db";

/** Friday noon in New York. */
const NOW = new Date("2026-12-11T17:00:00Z");

const params = (change: Partial<InventoryParams> = {}): InventoryParams => ({ ...parseInventoryParams({}), ...change });
const ids = (rows: { id: number }[]) => rows.map((row) => row.id).sort((a, b) => a - b);
const byText = new Intl.Collator("en-US").compare;

function allProducts(db: Db, sandboxId: string) {
  return db.select().from(products).where(eq(products.sandboxId, sandboxId));
}

function isSorted(rows: InventoryRow[], compare: (a: InventoryRow, b: InventoryRow) => number): boolean {
  return rows.every((row, i) => i === 0 || compare(rows[i - 1], row) <= 0);
}

describe("the inventory list", () => {
  let db: Db;
  let copy: string;

  beforeEach(async () => {
    db = await createTestDb();
    copy = await createSandbox(db, NOW);
  });

  it("filters to running low and by category, and searches name or SKU", async () => {
    const every = await allProducts(db, copy);

    const low = await listInventory(db, copy, params({ lowOnly: true }), NOW);
    expect(ids(low.rows)).toEqual(ids(every.filter((product) => product.stock <= product.reorderPoint)));
    expect(low.rows.length).toBeGreaterThan(0);
    expect(low.rows.every((row) => row.state === "low" || row.state === "out")).toBe(true);

    const pens = await listInventory(db, copy, params({ category: "Pens" }), NOW);
    expect(ids(pens.rows)).toEqual(ids(every.filter((product) => product.category === "Pens")));
    expect(pens.rows.length).toBeGreaterThan(0);
    expect(pens.categories).toEqual([...new Set(every.map((product) => product.category))].sort(byText));

    const matching = (q: string) =>
      every.filter((product) =>
        [product.name, product.variant, product.sku].some((value) => value.toLowerCase().includes(q.toLowerCase())),
      );
    for (const q of ["PLANNER", "nbk-dot", "sage"]) {
      const found = await listInventory(db, copy, params({ q }), NOW);
      expect(ids(found.rows)).toEqual(ids(matching(q)));
      expect(found.rows.length).toBeGreaterThan(0);
    }
    expect((await listInventory(db, copy, params({ q: "%" }), NOW)).rows).toEqual([]);
    expect((await listInventory(db, copy, params({ q: "_" }), NOW)).rows).toEqual([]);
    expect((await listInventory(db, copy, params({ category: "No such shelf" }), NOW)).rows).toEqual([]);
  });

  it("sorts by days left with out of stock first and no sales last", async () => {
    const every = await allProducts(db, copy);
    const sold = await unitsSoldByProduct(db, copy, new Date(NOW.getTime() - SALES_WINDOW_MS));
    const selling = every.find((product) => (sold.get(product.id) ?? 0) > 0 && product.stock > 0);
    expect(selling).toBeDefined();
    await updateProductNumber(db, copy, selling?.id ?? 0, "stock", 0);

    const { rows } = await listInventory(db, copy, params(), NOW);
    expect(rows).toHaveLength(every.length);
    expect(rows[0]).toMatchObject({ id: selling?.id, stock: 0, state: "out" });
    for (const row of rows) expect(row.daysOfCover).toBe(daysOfCover(row.stock, sold.get(row.id) ?? 0));
    const group = (row: InventoryRow) => (row.stock <= 0 ? 0 : row.daysOfCover === null ? 2 : 1);
    expect(
      isSorted(rows, (a, b) => group(a) - group(b) || (a.daysOfCover ?? 0) - (b.daysOfCover ?? 0)),
    ).toBe(true);
    expect(rows.some((row) => row.daysOfCover === null) ? rows.at(-1)?.daysOfCover : null).toBeNull();

    const byStock = (await listInventory(db, copy, params({ sort: "stock" }), NOW)).rows;
    expect(isSorted(byStock, (a, b) => a.stock - b.stock)).toBe(true);
    const byName = (await listInventory(db, copy, params({ sort: "name" }), NOW)).rows;
    expect(isSorted(byName, (a, b) => byText(a.name, b.name) || byText(a.variant, b.variant))).toBe(true);
  });

  it("edits stock and reorder point in its own copy only", async () => {
    const other = await createSandbox(db, NOW);
    const [product] = await allProducts(db, copy);
    const row = async (sandboxId: string) =>
      (
        await db
          .select({ stock: products.stock, reorderPoint: products.reorderPoint })
          .from(products)
          .where(and(eq(products.sandboxId, sandboxId), eq(products.id, product.id)))
      )[0];
    const before = await row(other);

    expect(await updateProductNumber(db, copy, product.id, "stock", 40)).toEqual({
      name: product.name,
      variant: product.variant,
    });
    expect(await updateProductNumber(db, copy, product.id, "reorderPoint", 0)).toEqual({
      name: product.name,
      variant: product.variant,
    });
    expect(await row(copy)).toEqual({ stock: 40, reorderPoint: 0 });
    expect(await row(other)).toEqual(before);
    expect(await updateProductNumber(db, copy, 99_999, "stock", 1)).toBeNull();
  });
});
