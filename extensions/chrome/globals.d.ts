// Types for the page scripts, which share one object, globalThis.TableExport. Used for type-checking only: the
// extension itself is the plain JavaScript files.

/** A table as it will be exported. */
interface TableData {
  /** The table's caption, label or nearest heading above it, else "Table 3". */
  name: string;
  /** The name as a file name, without an extension. */
  fileName: string;
  /** Every row, header rows first, each exactly `columns` long. Merged cells repeat in every slot they cover. */
  rows: string[][];
  /** How many of `rows` are header rows. */
  headerRows: number;
  columns: number;
  /** True when the table had more rows or columns than are exported. */
  truncated: boolean;
}

/** A cell's text read as a number, with the Excel number format that shows it the same way. */
interface ParsedNumber {
  value: number;
  format: string;
}

interface TableNaming {
  name: string;
  fileName: string;
}

interface TableExportRead {
  LIMITS: { tables: number; rows: number; columns: number; span: number };
  findTables(doc: Document): HTMLTableElement[];
  readTable(table: HTMLTableElement, position: number, naming?: TableNaming): TableData;
  tableName(table: HTMLTableElement, position: number): string;
  fileName(name: string, position: number): string;
  nameTables(tables: HTMLTableElement[]): TableNaming[];
  cellText(cell: Element): string;
  isRendered(el: Element): boolean;
}

interface TableExportValues {
  parseNumber(text: string): ParsedNumber | null;
}

interface TableExportText {
  toCsv(rows: string[][]): string;
  toTsv(rows: string[][]): string;
  defuse(cell: string): string;
}

interface ZipEntry {
  name: string;
  data: Uint8Array;
}

interface TableExportZip {
  crc32(bytes: Uint8Array): number;
  zipStored(entries: ZipEntry[]): Uint8Array<ArrayBuffer>;
}

interface TableExportXlsx {
  sheetName(name: string): string;
  buildXlsx(table: TableData): Uint8Array<ArrayBuffer>;
}

interface TableExportPanel {
  /** The attribute on the panel's host element, whose tables are never listed. */
  HOST_ATTRIBUTE: string;
  /** Opens the panel, or closes it if it's open. */
  toggle(): void;
}

interface TableExportApi {
  read: TableExportRead;
  values: TableExportValues;
  text: TableExportText;
  zip: TableExportZip;
  xlsx: TableExportXlsx;
  panel: TableExportPanel;
}

// eslint-disable-next-line no-var
declare var TableExport: TableExportApi;
