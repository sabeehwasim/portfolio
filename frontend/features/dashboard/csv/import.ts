import Papa from "papaparse";
import { FILE_REASONS, IMPORT_MAX_ROWS, MAX_PRODUCTS_PER_COPY } from "./limits";

export { IMPORT_MAX_BYTES, IMPORT_MAX_ROWS, MAX_PRODUCTS_PER_COPY } from "./limits";

/** One readable row of an import. `row` is its row in a spreadsheet, the header being row 1. */
export type ImportRow = {
  row: number;
  sku: string;
  stock?: number;
  reorderPoint?: number;
  priceCents?: number;
  name?: string;
  variant?: string;
  category?: string;
  colour?: string;
};

export type ImportError = { row: number; reason: string };

export type ParsedImport = { ok: true; rows: ImportRow[]; errors: ImportError[] } | { ok: false; reason: string };

/** A product as the import compares against it. */
export type ProductSnapshot = {
  id: number;
  sku: string;
  name: string;
  variant: string;
  stock: number;
  reorderPoint: number;
  priceCents: number;
};

export type FieldChange = { field: "stock" | "reorderPoint" | "priceCents"; before: number; after: number };

export type ProductChange = { productId: number; sku: string; name: string; variant: string; fields: FieldChange[] };

export type NewProduct = {
  sku: string;
  name: string;
  variant: string;
  category: string;
  colour: string;
  priceCents: number;
  stock: number;
  reorderPoint: number;
};

/** What applying a file would do: the changes, the new products, the rows that change nothing, and the problems. */
export type ImportPreview = {
  changes: ProductChange[];
  newProducts: NewProduct[];
  unchanged: number;
  errors: ImportError[];
};

/** The swatch a new product gets when the file gives it no colour. */
const DEFAULT_COLOUR = "#B8C0C8";

const MAX_NUMBER = 100_000;

const NUMBER_FIELDS = ["stock", "reorderPoint", "priceCents"] as const;

const TEXT_FIELDS = [
  { key: "name", label: "Name", max: 80 },
  { key: "variant", label: "Variant", max: 40 },
  { key: "category", label: "Category", max: 40 },
] as const;

const SKU_MAX = 40;

const ROW_REASONS = {
  missingSku: "Missing SKU.",
  longSku: `SKU must be ${SKU_MAX} characters or fewer.`,
  stock: "Stock must be a whole number from 0 to 100,000.",
  reorderPoint: "Reorder point must be a whole number from 0 to 100,000.",
  price: "Price must be an amount like 12.50.",
  colour: "Colour must be a hex colour like #A1B2C3.",
  newSku: "New SKU needs a name, variant and category.",
  full: `This demo copy holds at most ${MAX_PRODUCTS_PER_COPY} products.`,
  openQuote: "This row opens a quote that never closes, so it and the rows below it couldn't be read.",
};

/**
 * An uploaded file's text. UTF-8, with or without a byte order mark, as Excel's "CSV UTF-8" saves it; a file that
 * isn't valid UTF-8 is read as Windows-1252, which Excel's plain "CSV (Comma delimited)" writes.
 */
export function decodeCsv(bytes: ArrayBuffer | Uint8Array): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

/**
 * The separator the header row uses: a semicolon or tab where it has more of those than commas, otherwise a comma.
 * Read from the header alone, so a broken row further down can't change how the whole file is split.
 */
function headerDelimiter(body: string): string {
  const header = body.split(/\r\n|\n|\r/, 1)[0];
  const uses = (mark: string) => header.split(mark).length - 1;
  return [";", "\t"].reduce((best, mark) => (uses(mark) > uses(best) ? mark : best), ",");
}

/** A spreadsheet header, such as "Reorder Point " or "SKU", as the column it names. */
function columnName(header: string): string {
  const name = header.trim().toLowerCase().replace(/\s+/g, "_");
  return name === "color" ? "colour" : name;
}

/** The export puts an apostrophe before text a spreadsheet would run as a formula; reading it back takes it off. */
function cell(value: unknown): string {
  return typeof value === "string" ? value.trim().replace(/^'(?=[=+\-@\t\r])/, "") : "";
}

/** A record with nothing in it, such as a blank line or a row of empty cells. */
function isBlank(record: Record<string, unknown>): boolean {
  return Object.values(record).every((value) => (Array.isArray(value) ? value.every((v) => cell(v) === "") : cell(value) === ""));
}

function wholeNumber(text: string): number | null {
  if (!/^\d+$/.test(text)) return null;
  const number = Number(text);
  return number <= MAX_NUMBER ? number : null;
}

/** Dollars as cents: "12", "12.5", "12.50" and "$12.50", or "12,50" with a decimal comma. Never "1,250". */
function priceCents(text: string): number | null {
  const match = /^\$?(\d{1,6})(?:[.,](\d{1,2}))?$/.exec(text);
  if (!match) return null;
  return Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
}

/** Everything in a row besides its SKU, or the reason the row can't be used. */
function readCells(record: Record<string, unknown>): Omit<ImportRow, "row" | "sku"> | string {
  const fields: Omit<ImportRow, "row" | "sku"> = {};
  const stock = cell(record.stock);
  if (stock !== "") {
    const value = wholeNumber(stock);
    if (value === null) return ROW_REASONS.stock;
    fields.stock = value;
  }
  const reorderPoint = cell(record.reorder_point);
  if (reorderPoint !== "") {
    const value = wholeNumber(reorderPoint);
    if (value === null) return ROW_REASONS.reorderPoint;
    fields.reorderPoint = value;
  }
  const price = cell(record.price);
  if (price !== "") {
    const value = priceCents(price);
    if (value === null) return ROW_REASONS.price;
    fields.priceCents = value;
  }
  for (const { key, label, max } of TEXT_FIELDS) {
    const text = cell(record[key]);
    if (text.length > max) return `${label} must be ${max} characters or fewer.`;
    if (text !== "") fields[key] = text;
  }
  const colour = cell(record.colour);
  if (colour !== "") {
    if (!/^#[0-9a-f]{6}$/i.test(colour)) return ROW_REASONS.colour;
    fields.colour = colour.toUpperCase();
  }
  return fields;
}

/**
 * Reads an import file as spreadsheets save it: a byte order mark, CRLF line ends, commas or semicolons, and
 * loose headers ("SKU ", "Reorder Point") are all fine, and unknown columns are ignored. A file that can't be
 * read at all gets one reason. Otherwise each row is either read or refused with its row number and a reason;
 * blank rows are skipped but still counted, so the numbers match the spreadsheet's. A quote that never closes
 * runs to the end of the file, so its row is refused and nothing below it is read.
 */
export function parseImportCsv(text: string): ParsedImport {
  if (text.includes("\u0000")) return { ok: false, reason: FILE_REASONS.binary };
  const body = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  if (body.trim() === "") return { ok: false, reason: FILE_REASONS.empty };

  const { data, meta, errors: problems } = Papa.parse<Record<string, unknown>>(body, {
    header: true,
    transformHeader: columnName,
    delimiter: headerDelimiter(body),
  });
  const quoteNeverCloses = problems.some((problem) => problem.code === "MissingQuotes");
  // A quote opened in the header takes the whole file into the column names, leaving no rows to report it on.
  if (quoteNeverCloses && data.length === 0) return { ok: false, reason: FILE_REASONS.headerQuote };
  if (!meta.fields?.includes("sku")) return { ok: false, reason: FILE_REASONS.noSku };
  // The unclosed quote takes the rest of the file into one cell, which makes its row the last record.
  const openQuote = quoteNeverCloses ? data.length - 1 : -1;
  const records = data.flatMap((record, index) =>
    index === openQuote || isBlank(record) ? [] : [{ record, row: index + 2 }],
  );
  if (records.length > IMPORT_MAX_ROWS) return { ok: false, reason: FILE_REASONS.tooManyRows };

  const rows: ImportRow[] = [];
  const errors: ImportError[] = [];
  const firstRow = new Map<string, number>();
  for (const { record, row } of records) {
    const sku = cell(record.sku).toUpperCase();
    if (sku === "") {
      errors.push({ row, reason: ROW_REASONS.missingSku });
      continue;
    }
    if (sku.length > SKU_MAX) {
      errors.push({ row, reason: ROW_REASONS.longSku });
      continue;
    }
    const first = firstRow.get(sku);
    if (first !== undefined) {
      errors.push({ row, reason: `SKU ${sku} appears more than once (first on row ${first}).` });
      continue;
    }
    firstRow.set(sku, row);
    const cells = readCells(record);
    if (typeof cells === "string") errors.push({ row, reason: cells });
    else rows.push({ row, sku, ...cells });
  }
  if (openQuote >= 0) errors.push({ row: openQuote + 2, reason: ROW_REASONS.openQuote });
  return { ok: true, rows, errors };
}

/**
 * What importing `rows` into a copy holding `existing` would do. A known SKU changes its stock, reorder point or
 * price where the file gives a different number; other columns of a known SKU are ignored. A new SKU needs a
 * name, variant and category, and gets 0 for any number and a grey swatch for a colour it doesn't give. New
 * products stop once the copy would pass `MAX_PRODUCTS_PER_COPY`.
 */
export function previewImport(rows: ImportRow[], errors: ImportError[], existing: ProductSnapshot[]): ImportPreview {
  const bySku = new Map(existing.map((product) => [product.sku.toUpperCase(), product]));
  const preview: ImportPreview = { changes: [], newProducts: [], unchanged: 0, errors: [...errors] };
  let room = MAX_PRODUCTS_PER_COPY - existing.length;

  for (const row of rows) {
    const product = bySku.get(row.sku);
    if (product) {
      const fields = NUMBER_FIELDS.flatMap((field): FieldChange[] => {
        const after = row[field];
        return after !== undefined && after !== product[field] ? [{ field, before: product[field], after }] : [];
      });
      if (fields.length === 0) preview.unchanged += 1;
      else preview.changes.push({ productId: product.id, sku: product.sku, name: product.name, variant: product.variant, fields });
    } else if (!row.name || !row.variant || !row.category) {
      preview.errors.push({ row: row.row, reason: ROW_REASONS.newSku });
    } else if (room <= 0) {
      preview.errors.push({ row: row.row, reason: ROW_REASONS.full });
    } else {
      room -= 1;
      preview.newProducts.push({
        sku: row.sku,
        name: row.name,
        variant: row.variant,
        category: row.category,
        colour: row.colour ?? DEFAULT_COLOUR,
        priceCents: row.priceCents ?? 0,
        stock: row.stock ?? 0,
        reorderPoint: row.reorderPoint ?? 0,
      });
    }
  }
  preview.errors.sort((a, b) => a.row - b.row);
  return preview;
}

/** How many products applying the preview changes or adds. */
export function changeCount(preview: ImportPreview): number {
  return preview.changes.length + preview.newProducts.length;
}
