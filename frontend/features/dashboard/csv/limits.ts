// What an import may hold, and the reasons a whole file is refused. Kept apart from the parser so the import
// form can check a file's size in the browser without bringing the parser along.

/** At most 200 KB, checked before the file is read. */
export const IMPORT_MAX_BYTES = 200 * 1024;

/** At most 500 rows below the header; blank rows don't count. */
export const IMPORT_MAX_ROWS = 500;

/**
 * A copy holds at most 200 products (it starts with 40), so imports can grow a copy by a bounded amount and the
 * storage sums for 2,000 live copies stay true.
 */
export const MAX_PRODUCTS_PER_COPY = 200;

/** Why a whole file can't be read. */
export const FILE_REASONS = {
  noFile: "Choose a CSV file first.",
  empty: "The file is empty.",
  noSku: "The file needs a sku column.",
  tooManyRows: "The file has more than 500 rows.",
  tooLarge: "The file is larger than 200 KB.",
  binary: "This doesn't look like a CSV file.",
  headerQuote: "The header row opens a quote that never closes, so the file couldn't be read.",
} as const;
