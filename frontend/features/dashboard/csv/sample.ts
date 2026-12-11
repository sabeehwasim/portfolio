import { toCsv } from "./write";

export const SAMPLE_FILENAME = "dotwell-stock-update.csv";

/**
 * The prepared file behind "Try a sample file", written against the catalog's SKUs: a delivery that raises stock
 * on four products (to levels a fresh copy never has, so they always count as changes), a new price, a row that
 * already matches, two new products, and one row with a mistake. Saved as spreadsheets save CSV: a byte order
 * mark and CRLF line ends.
 */
export const SAMPLE_IMPORT_CSV = toCsv(
  ["sku", "name", "variant", "category", "colour", "price", "stock", "reorder_point"],
  [
    ["NBK-DOT-A5-BLACK", "", "", "", "", "", 240, ""],
    ["NBK-DOT-A5-CLAY", "", "", "", "", "", 220, 30],
    ["NBK-POCKET-3-KRAFT", "", "", "", "", "", 260, ""],
    ["PEN-GEL-05-BLACK", "", "", "", "", "", 300, 40],
    ["WSH-MINT", "", "", "", "", "3.25", "", ""],
    ["PLN-WEEKLY-SAGE", "", "", "", "", "28.00", "", ""],
    ["STK-ROUND-SAGE", "Round Stickers", "Sage", "Stickers", "#9DB59A", "4.50", 60, 12],
    ["NBK-DOT-A5-OLIVE", "Dot Grid Notebook A5", "Olive", "Notebooks", "#6B7A3C", "18.00", 40, 10],
    ["PEN-FOUNTAIN-TEAL", "", "", "", "", "", "a dozen", ""],
  ],
);
