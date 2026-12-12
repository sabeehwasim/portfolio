// @vitest-environment node
import { and, eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/db/client";
import { products } from "@/db/schema";
import {
  changeCount,
  decodeCsv,
  type ImportPreview,
  MAX_PRODUCTS_PER_COPY,
  type ParsedImport,
  type ProductSnapshot,
  parseImportCsv,
  previewImport,
} from "@/features/dashboard/csv/import";
import { SAMPLE_IMPORT_CSV } from "@/features/dashboard/csv/sample";
import { inventoryCsv } from "@/features/dashboard/csv/write";
import { applyImport, isUniqueViolation } from "@/features/dashboard/mutations";
import { productsForImport } from "@/features/dashboard/queries/inventory";
import { createSandbox } from "@/features/dashboard/sandbox";
import { createTestDb } from "../../helpers/test-db";

/** Friday noon in New York. */
const NOW = new Date("2026-12-11T17:00:00Z");

const STOCK = "Stock must be a whole number from 0 to 100,000.";
const PRICE = "Price must be an amount like 12.50.";

const EXISTING: ProductSnapshot[] = [
  { id: 1, sku: "PEN-GEL-05-BLACK", name: "Gel Pen 0.5", variant: "Black", stock: 12, reorderPoint: 10, priceCents: 350 },
  { id: 2, sku: "WSH-MINT", name: "Washi Tape", variant: "Mint", stock: 30, reorderPoint: 8, priceCents: 450 },
];

/** The parse, which these tests expect to read the file. */
function parsed(text: string): Extract<ParsedImport, { ok: true }> {
  const result = parseImportCsv(text);
  if (!result.ok) throw new Error(`Refused: ${result.reason}`);
  return result;
}

function preview(text: string, existing: ProductSnapshot[] = EXISTING): ImportPreview {
  const { rows, errors } = parsed(text);
  return previewImport(rows, errors, existing);
}

describe("reading an import file", () => {
  it("reads Excel's BOM, CRLF line ends and loose headers", () => {
    expect(parseImportCsv("﻿SKU , Stock\r\npen-gel-blk, 40 \r\n")).toEqual({
      ok: true,
      rows: [{ row: 2, sku: "PEN-GEL-BLK", stock: 40 }],
      errors: [],
    });
  });

  it("reads semicolon-separated files, with a decimal comma in prices", () => {
    expect(parsed("sku;Reorder Point;price\nPEN-GEL-05-BLACK;12;3,75\n").rows).toEqual([
      { row: 2, sku: "PEN-GEL-05-BLACK", reorderPoint: 12, priceCents: 375 },
    ]);
  });

  it("accepts 12.5, 12.50 and $12.50 as prices", () => {
    for (const price of ["12.5", "12.50", "$12.50", " $12.50 "]) {
      expect(parsed(`sku,price\nA,${price}\n`).rows).toEqual([{ row: 2, sku: "A", priceCents: 1250 }]);
    }
    expect(parsed("sku,price\nA,12\n").rows).toEqual([{ row: 2, sku: "A", priceCents: 1200 }]);
    for (const price of ['"1,250"', "12.505", "-3", "twelve", "$", "1e3"]) {
      expect(parsed(`sku,price\nA,${price}\n`).errors).toEqual([{ row: 2, reason: PRICE }]);
    }
  });

  it("numbers errors by spreadsheet row and explains them", () => {
    expect(parseImportCsv("sku,stock\n,5\nPEN-GEL-BLK,twelve\n\nPEN-GEL-RED,3\n")).toEqual({
      ok: true,
      rows: [{ row: 5, sku: "PEN-GEL-RED", stock: 3 }],
      errors: [
        { row: 2, reason: "Missing SKU." },
        { row: 3, reason: STOCK },
      ],
    });
  });

  it("a quote that never closes is reported on its own row", () => {
    const reason = "This row opens a quote that never closes, so it and the rows below it couldn't be read.";
    expect(parseImportCsv('sku,stock\nPEN-1,5\n"PEN-2,6\nPEN-3,7\n')).toEqual({
      ok: true,
      rows: [{ row: 2, sku: "PEN-1", stock: 5 }],
      errors: [{ row: 3, reason }],
    });
    // Semicolons, a blank row and a quote opened mid-row: the row number still matches the spreadsheet.
    expect(parseImportCsv('sku;stock\r\nPEN-1;5\r\n\r\nPEN-2;"6\r\nPEN-3;7\r\n')).toEqual({
      ok: true,
      rows: [{ row: 2, sku: "PEN-1", stock: 5 }],
      errors: [{ row: 4, reason }],
    });
  });

  it("a quote that never closes in the header row is reported for the whole file", () => {
    const reason = "The header row opens a quote that never closes, so the file couldn't be read.";
    expect(parseImportCsv('sku,"stock\nPEN-1,5\n')).toEqual({ ok: false, reason });
    expect(parseImportCsv('"sku,stock\nPEN-1,5\n')).toEqual({ ok: false, reason });
  });

  it("an Excel ANSI CSV reads accented names right", () => {
    const text = "sku,name,variant,category\nNBK-CAFE,Café Crème,A5,Notebooks\n";
    const utf8 = new TextEncoder().encode(text);
    // Excel's plain "CSV (Comma delimited)" writes Windows-1252, where é and è are one byte each.
    const ansi = Uint8Array.from(text, (char) => char.charCodeAt(0));
    const withBom = Uint8Array.from([0xef, 0xbb, 0xbf, ...utf8]);
    for (const bytes of [ansi, utf8, withBom]) {
      expect(parsed(decodeCsv(bytes)).rows).toEqual([
        { row: 2, sku: "NBK-CAFE", name: "Café Crème", variant: "A5", category: "Notebooks" },
      ]);
    }
  });

  it("explains every kind of bad cell", () => {
    const text = [
      "sku,stock,reorder_point,colour,name,variant,category",
      "A,100001",
      "B,,-1",
      "C,,,blue",
      `D,,,,${"n".repeat(81)}`,
      `E,,,,,${"v".repeat(41)}`,
      `F,,,,,,${"c".repeat(41)}`,
      `${"S".repeat(41)},1`,
      `G,100000,0,#a1b2c3,${"n".repeat(80)},${"v".repeat(40)},${"c".repeat(40)}`,
    ].join("\n");
    const { rows, errors } = parsed(text);
    expect(errors).toEqual([
      { row: 2, reason: STOCK },
      { row: 3, reason: "Reorder point must be a whole number from 0 to 100,000." },
      { row: 4, reason: "Colour must be a hex colour like #A1B2C3." },
      { row: 5, reason: "Name must be 80 characters or fewer." },
      { row: 6, reason: "Variant must be 40 characters or fewer." },
      { row: 7, reason: "Category must be 40 characters or fewer." },
      { row: 8, reason: "SKU must be 40 characters or fewer." },
    ]);
    expect(rows).toEqual([
      {
        row: 9,
        sku: "G",
        stock: 100_000,
        reorderPoint: 0,
        colour: "#A1B2C3",
        name: "n".repeat(80),
        variant: "v".repeat(40),
        category: "c".repeat(40),
      },
    ]);
  });

  it("flags a SKU that appears twice", () => {
    expect(parseImportCsv("sku,stock\nPEN-A,1\nWSH-B,2\n pen-a ,3\n")).toEqual({
      ok: true,
      rows: [
        { row: 2, sku: "PEN-A", stock: 1 },
        { row: 3, sku: "WSH-B", stock: 2 },
      ],
      errors: [{ row: 4, reason: "SKU PEN-A appears more than once (first on row 2)." }],
    });
  });

  it("refuses empty, SKU-less, binary and over-long files with a reason", () => {
    expect(parseImportCsv("")).toEqual({ ok: false, reason: "The file is empty." });
    expect(parseImportCsv(" \r\n\r\n")).toEqual({ ok: false, reason: "The file is empty." });
    expect(parseImportCsv("name,stock\nGel Pen,1\n")).toEqual({ ok: false, reason: "The file needs a sku column." });
    expect(parseImportCsv("sku,stock\nPEN\u0000,1\n")).toEqual({ ok: false, reason: "This doesn't look like a CSV file." });
    const lines = (count: number) => ["sku,stock", ...Array.from({ length: count }, (_, i) => `SKU-${i},1`)].join("\n");
    expect(parseImportCsv(lines(501))).toEqual({ ok: false, reason: "The file has more than 500 rows." });
    expect(parsed(`${lines(500)}\n\n\n`).rows).toHaveLength(500);
  });

  it("treats a header-only file as nothing to change", () => {
    expect(parseImportCsv("sku,stock\r\n")).toEqual({ ok: true, rows: [], errors: [] });
    expect(parseImportCsv("SKU")).toEqual({ ok: true, rows: [], errors: [] });
  });

  it("reads back what the export writes, apostrophes before formulas included", () => {
    const row = {
      sku: "PEN-MINUS",
      name: "-Minus Pen",
      variant: "=Teal",
      category: "@Pens",
      colour: "#23262B",
      priceCents: 450,
      stock: 12,
      reorderPoint: 10,
    };
    expect(parsed(inventoryCsv([row])).rows).toEqual([
      { row: 2, sku: "PEN-MINUS", name: "-Minus Pen", variant: "=Teal", category: "@Pens", colour: "#23262B", priceCents: 450, stock: 12, reorderPoint: 10 },
    ]);
  });
});

describe("previewing an import", () => {
  it("previews before and after, new products, unchanged rows and errors", () => {
    const result = preview(
      [
        "sku,stock,reorder_point,price,name,variant,category",
        "PEN-GEL-05-BLACK,40,10,3.50",
        "WSH-MINT,30,,4.50",
        "STK-ROUND,5,,4,Round Stickers,Sage,Stickers",
        "PEN-X,abc",
        "wsh-mint,,9",
      ].join("\n"),
    );
    expect(result).toEqual({
      changes: [
        {
          productId: 1,
          sku: "PEN-GEL-05-BLACK",
          name: "Gel Pen 0.5",
          variant: "Black",
          fields: [{ field: "stock", before: 12, after: 40 }],
        },
      ],
      newProducts: [
        {
          sku: "STK-ROUND",
          name: "Round Stickers",
          variant: "Sage",
          category: "Stickers",
          colour: "#B8C0C8",
          priceCents: 400,
          stock: 5,
          reorderPoint: 0,
        },
      ],
      unchanged: 1,
      errors: [
        { row: 5, reason: STOCK },
        { row: 6, reason: "SKU WSH-MINT appears more than once (first on row 3)." },
      ],
    });
    expect(changeCount(result)).toBe(2);
  });

  it("lists every changed number of a product", () => {
    const result = preview("sku,price,stock,reorder_point\nWSH-MINT,$4.75,0,12\n");
    expect(result.changes[0].fields).toEqual([
      { field: "stock", before: 30, after: 0 },
      { field: "reorderPoint", before: 8, after: 12 },
      { field: "priceCents", before: 450, after: 475 },
    ]);
  });

  it("needs name, variant and category only for a new SKU", () => {
    const result = preview(
      [
        "sku,stock,name,variant,category",
        "WSH-MINT,31",
        "STK-NEW,1,Stickers,,Stickers",
        "STK-OTHER,1,Round Stickers,Sage,",
        "STK-OK,,Round Stickers,Sage,Stickers",
      ].join("\n"),
    );
    expect(result.changes.map((change) => change.sku)).toEqual(["WSH-MINT"]);
    expect(result.newProducts).toEqual([
      expect.objectContaining({ sku: "STK-OK", stock: 0, reorderPoint: 0, priceCents: 0, colour: "#B8C0C8" }),
    ]);
    expect(result.errors).toEqual([
      { row: 3, reason: "New SKU needs a name, variant and category." },
      { row: 4, reason: "New SKU needs a name, variant and category." },
    ]);
  });

  it("stops adding products at 200 per copy", () => {
    const existing = Array.from({ length: MAX_PRODUCTS_PER_COPY - 2 }, (_, i) => ({
      ...EXISTING[0],
      id: i + 1,
      sku: `SKU-${i + 1}`,
    }));
    const result = preview(
      ["sku,name,variant,category", "NEW-1,A,B,C", "NEW-2,A,B,C", "NEW-3,A,B,C"].join("\n"),
      existing,
    );
    expect(result.newProducts.map((product) => product.sku)).toEqual(["NEW-1", "NEW-2"]);
    expect(result.errors).toEqual([{ row: 4, reason: "This demo copy holds at most 200 products." }]);
  });
});

describe("applying an import", () => {
  let db: Db;

  beforeEach(async () => {
    db = await createTestDb();
  });

  async function productBySku(sandboxId: string, sku: string) {
    const [product] = await db
      .select()
      .from(products)
      .where(and(eq(products.sandboxId, sandboxId), eq(products.sku, sku)));
    return product;
  }

  it("the sample changes some stock, adds 2 products and has 1 bad row", async () => {
    const id = await createSandbox(db, NOW);
    const { rows, errors } = parsed(SAMPLE_IMPORT_CSV);
    const result = previewImport(rows, errors, await productsForImport(db, id));
    expect(result.newProducts).toHaveLength(2);
    expect(result.errors).toHaveLength(1);
    expect(result.changes.length).toBeGreaterThanOrEqual(3);
    expect(result.changes.some((change) => change.fields.some((field) => field.field === "stock"))).toBe(true);
  });

  it("applies valid rows in its own copy only", async () => {
    const a = await createSandbox(db, NOW);
    const b = await createSandbox(db, NOW);
    const existing = await productsForImport(db, a);
    const top = Math.max(...existing.map((product) => product.id));
    const result = preview(
      [
        "sku,stock,reorder_point,price,name,variant,category,colour",
        "WSH-MINT,250,40,$4.75",
        "STK-ROUND-SAGE,60,12,4.50,Round Stickers,Sage,Stickers,#9db59a",
        "NBK-DOT-A5-OLIVE,40,,18,Dot Grid Notebook A5,Olive,Notebooks",
        "PEN-X,lots",
      ].join("\n"),
      existing,
    );
    const beforeB = await productBySku(b, "WSH-MINT");

    expect(await applyImport(db, a, result)).toBe(changeCount(result));
    expect(changeCount(result)).toBe(3);
    expect(await productBySku(a, "WSH-MINT")).toMatchObject({ stock: 250, reorderPoint: 40, priceCents: 475 });
    expect(await productBySku(a, "STK-ROUND-SAGE")).toMatchObject({
      id: top + 1,
      name: "Round Stickers",
      variant: "Sage",
      category: "Stickers",
      colour: "#9DB59A",
      priceCents: 450,
      stock: 60,
      reorderPoint: 12,
    });
    expect(await productBySku(a, "NBK-DOT-A5-OLIVE")).toMatchObject({ id: top + 2, colour: "#B8C0C8", reorderPoint: 0 });
    expect(await productBySku(b, "WSH-MINT")).toEqual(beforeB);
    expect(await productBySku(b, "STK-ROUND-SAGE")).toBeUndefined();
    expect(await productsForImport(db, b)).toHaveLength(existing.length);
  });

  it("applies nothing when any part fails, as when a SKU was added in the meantime", async () => {
    const id = await createSandbox(db, NOW);
    const text = "sku,stock,name,variant,category\nWSH-MINT,250\nSTK-ROUND-SAGE,60,Round Stickers,Sage,Stickers\n";
    const first = preview(text, await productsForImport(db, id));
    const stale = preview(text, await productsForImport(db, id));
    await applyImport(db, id, first);
    await db
      .update(products)
      .set({ stock: 7 })
      .where(and(eq(products.sandboxId, id), eq(products.sku, "WSH-MINT")));

    const failure = await applyImport(db, id, stale).catch((error: unknown) => error);
    expect(isUniqueViolation(failure)).toBe(true);
    expect(await productBySku(id, "WSH-MINT")).toMatchObject({ stock: 7 });
    expect(isUniqueViolation(new Error("something else"))).toBe(false);
  });

  it("does nothing for a preview with nothing to apply", async () => {
    const id = await createSandbox(db, NOW);
    expect(await applyImport(db, id, { changes: [], newProducts: [], unchanged: 3, errors: [] })).toBe(0);
  });
});
