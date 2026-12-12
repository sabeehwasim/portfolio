import { afterAll, describe, expect, it } from "vitest";
import { loadPageScripts, resetPageScripts } from "./load";
import { readZip } from "./zip-reader";

const { xlsx } = loadPageScripts("values", "zip", "xlsx");
afterAll(() => resetPageScripts());

const PARTS = [
  "[Content_Types].xml", "_rels/.rels", "xl/workbook.xml", "xl/_rels/workbook.xml.rels", "xl/styles.xml",
  "xl/worksheets/sheet1.xml",
];

function tableOf(rows: string[][], headerRows = 1, name = "Wholesale prices, spring 2027"): TableData {
  return { name, fileName: "x", rows, headerRows, columns: rows[0].length, truncated: false };
}

const prices = tableOf([
  ["Code", "Product", "Pack", "Unit price", "Trade price", "Margin", "Price change"],
  ["007", "Fountain pen\nTeal", "Box of 10", "£1.20", "£0.84", "30%", "−£0.20"],
  ["DW-0042", "Notebook, A5", "Pack of 5", "£1,234.50", "£2.10", "12.5%", "£0.10"],
  ...Array.from({ length: 8 }, (_, i) => [`DW-01${i}`, `Item ${i}`, "Single", "£2.00", "£1.40", "30%", "£0.00"]),
]);

/** The workbook's parts, parsed, with helpers to find a cell and its style. */
function open(table: TableData) {
  const files = readZip(xlsx.buildXlsx(table));
  const text = (name: string) => new TextDecoder().decode(files.get(name));
  const parse = (name: string) => new DOMParser().parseFromString(text(name), "application/xml");
  const sheet = parse("xl/worksheets/sheet1.xml");
  const styles = parse("xl/styles.xml");
  const workbook = parse("xl/workbook.xml");
  const xf = (cell: Element) => styles.getElementsByTagName("cellXfs")[0]
    .getElementsByTagName("xf")[Number(cell.getAttribute("s") ?? 0)];
  return {
    files, text, parse, sheet, workbook,
    cell(ref: string): Element {
      const found = [...sheet.getElementsByTagName("c")].find((c) => c.getAttribute("r") === ref);
      if (!found) throw new Error(`no cell ${ref}`);
      return found;
    },
    format(cell: Element): string {
      const id = xf(cell).getAttribute("numFmtId");
      const custom = [...styles.getElementsByTagName("numFmt")].find((f) => f.getAttribute("numFmtId") === id);
      return custom?.getAttribute("formatCode") ?? `builtin ${id}`;
    },
    bold(cell: Element): boolean {
      const font = styles.getElementsByTagName("fonts")[0].getElementsByTagName("font")[Number(xf(cell).getAttribute("fontId"))];
      return font.getElementsByTagName("b").length === 1;
    },
  };
}

describe("Excel files", () => {
  it("has the parts Excel needs, each well-formed XML", () => {
    const book = open(prices);
    expect([...book.files.keys()].sort()).toEqual([...PARTS].sort());
    for (const name of PARTS) {
      expect(book.parse(name).getElementsByTagName("parsererror"), name).toHaveLength(0);
    }
    const overrides = [...book.parse("[Content_Types].xml").getElementsByTagName("Override")].map((o) => o.getAttribute("PartName"));
    expect(overrides.sort()).toEqual(["/xl/styles.xml", "/xl/workbook.xml", "/xl/worksheets/sheet1.xml"]);
  });

  it("names the sheet after the table", () => {
    const sheet = open(prices).workbook.getElementsByTagName("sheet")[0];
    expect(sheet.getAttribute("name")).toBe("Wholesale prices, spring 2027");
  });

  it("writes text as inline strings and real numbers as numbers with their format", () => {
    const book = open(prices);
    const price = book.cell("D3");
    expect(price.getAttribute("t")).toBeNull();
    expect(price.getElementsByTagName("v")[0].textContent).toBe("1234.5");
    expect(book.format(price)).toBe('"£"#,##0.00');
    expect(book.cell("D2").getElementsByTagName("v")[0].textContent).toBe("1.2");
    expect(book.cell("G2").getElementsByTagName("v")[0].textContent).toBe("-0.2");
    expect(book.cell("F3").getElementsByTagName("v")[0].textContent).toBe("0.125");
    expect(book.format(book.cell("F3"))).toBe("0.0%");
    const code = book.cell("A2");
    expect(code.getAttribute("t")).toBe("inlineStr");
    expect(code.textContent).toBe("007");
    expect(book.cell("B2").textContent).toBe("Fountain pen\nTeal");
  });

  it("keeps header cells as text and makes them bold", () => {
    const book = open(tableOf([["Year", "2027"], ["Sales", "£5"]]));
    expect(book.cell("B1").getAttribute("t")).toBe("inlineStr");
    expect(book.cell("B1").textContent).toBe("2027");
    expect(book.bold(book.cell("A1"))).toBe(true);
    expect(book.bold(book.cell("A2"))).toBe(false);
  });

  it("freezes the header rows", () => {
    const pane = open(tableOf(prices.rows, 2)).sheet.getElementsByTagName("pane")[0];
    expect(pane.getAttribute("ySplit")).toBe("2");
    expect(pane.getAttribute("topLeftCell")).toBe("A3");
    expect(pane.getAttribute("state")).toBe("frozen");
    expect(open(tableOf(prices.rows, 0)).sheet.getElementsByTagName("pane")).toHaveLength(0);
  });

  it("adds a filter only when there is exactly one header row", () => {
    const book = open(prices);
    expect(book.sheet.getElementsByTagName("autoFilter")[0].getAttribute("ref")).toBe("A1:G11");
    const name = book.workbook.getElementsByTagName("definedName")[0];
    expect(name.getAttribute("name")).toBe("_xlnm._FilterDatabase");
    expect(name.getAttribute("hidden")).toBe("1");
    expect(name.getAttribute("localSheetId")).toBe("0");
    expect(name.textContent).toBe("'Wholesale prices, spring 2027'!$A$1:$G$11");
    for (const headerRows of [0, 2]) {
      const other = open(tableOf(prices.rows, headerRows));
      expect(other.sheet.getElementsByTagName("autoFilter")).toHaveLength(0);
      expect(other.workbook.getElementsByTagName("definedName")).toHaveLength(0);
    }
  });

  it("sets column widths from the content, 8 to 60 characters", () => {
    const book = open(tableOf([
      ["Code", "Description", "Note", "n"],
      ["DW-0042", "y".repeat(100), "short\nmuch longer line", "1"],
    ]));
    const widths = [...book.sheet.getElementsByTagName("col")].map((col) => Number(col.getAttribute("width")));
    expect(widths).toEqual([9, 60, 18, 8]);
  });

  it("escapes XML and drops characters XML can't carry", () => {
    const book = open(tableOf([["One", "Two"], ['<&>"', "\u0001ok"], [" padded ", "x"]]));
    expect(book.text("xl/worksheets/sheet1.xml")).toContain("&lt;&amp;&gt;");
    expect(book.cell("A2").textContent).toBe('<&>"');
    expect(book.cell("B2").textContent).toBe("ok");
    const padded = book.cell("A3").getElementsByTagName("t")[0];
    expect(padded.getAttribute("xml:space")).toBe("preserve");
    expect(padded.textContent).toBe(" padded ");
  });

  it("keeps a cell within Excel's 32,767 characters", () => {
    const book = open(tableOf([["One", "Two"], ["x".repeat(40_000), "y"]]));
    expect(book.cell("A2").textContent).toHaveLength(32_767);
  });

  it("names columns past Z", () => {
    const header = Array.from({ length: 28 }, (_, i) => `Column ${i + 1}`);
    const book = open(tableOf([header, header.map(() => "x")]));
    expect(book.cell("AB1").textContent).toBe("Column 28");
    expect(book.sheet.getElementsByTagName("autoFilter")[0].getAttribute("ref")).toBe("A1:AB2");
  });

  it.each([
    ["Wholesale prices, spring 2027", "Wholesale prices, spring 2027"], ["a/b\\c?d*e[f]g:h", "abcdefgh"],
    ["x".repeat(40), "x".repeat(31)], ["''", "Table"], ["History", "History table"], ["'Quoted'", "Quoted"],
    // Excel counts UTF-16 units, and an emoji takes two; one is never cut in half.
    [`${"x".repeat(30)}\u{1F600}`, "x".repeat(30)], ["\u{1F600}".repeat(16), "\u{1F600}".repeat(15)],
  ])("sheet name %s → %s", (name, expected) => expect(xlsx.sheetName(name)).toBe(expected));
});
