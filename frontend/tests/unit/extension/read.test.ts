import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { loadPageScripts, resetPageScripts } from "./load";

const square = "<tr><td>a</td><td>b</td></tr><tr><td>c</td><td>d</td></tr>";

let read: TableExportRead;

beforeEach(() => {
  read = loadPageScripts("read").read;
});

afterEach(() => {
  resetPageScripts();
  document.body.innerHTML = "";
});

function table(id: string): HTMLTableElement {
  return document.getElementById(id) as HTMLTableElement;
}

function rowsOf(html: string): string[][] {
  document.body.innerHTML = `<table id="t">${html}</table>`;
  return read.readTable(table("t"), 1).rows;
}

describe("finding tables", () => {
  it("finds tables in page order and skips layout, hidden and tiny ones", () => {
    document.body.innerHTML = `
      <table role="presentation">${square}</table>
      <table id="first">${square}</table>
      <table role="none">${square}</table>
      <table style="display:none">${square}</table>
      <div hidden><table>${square}</table></div>
      <div data-table-export><table>${square}</table></div>
      <table><tr><td>a</td><td>b</td><td>c</td></tr></table>
      <table><tr><td>a</td></tr><tr><td>b</td></tr><tr><td>c</td></tr></table>
      <table id="second">${square}</table>`;
    expect(read.findTables(document).map((t) => t.id)).toEqual(["first", "second"]);
  });

  it("stops at 100 tables", () => {
    document.body.innerHTML = Array.from({ length: 101 }, (_, i) => `<table id="t${i}">${square}</table>`).join("");
    const found = read.findTables(document);
    expect(read.LIMITS.tables).toBe(100);
    expect(found).toHaveLength(100);
    expect(found.at(-1)?.id).toBe("t99");
  });
});

describe("naming tables", () => {
  it("names a table by caption, then label, then labelledby, then the nearest heading above, then its position", () => {
    document.body.innerHTML = `
      <table id="none">${square}</table>
      <h2>Prices</h2>
      <table id="caption" aria-label="Not this"><caption>  Spring
        prices <sup>[1]</sup></caption>${square}</table>
      <table id="label" aria-label=" Stock   levels ">${square}</table>
      <span id="l1">Delivery</span><span id="l2">charges</span>
      <table id="labelledby" aria-labelledby="l1 l2">${square}</table>
      <h3>Minimum <em>order</em></h3>
      <p>Orders under the minimum are sent back.</p>
      <table id="heading">${square}</table>`;
    expect(read.tableName(table("none"), 3)).toBe("Table 3");
    expect(read.tableName(table("caption"), 1)).toBe("Spring prices");
    expect(read.tableName(table("label"), 1)).toBe("Stock levels");
    expect(read.tableName(table("labelledby"), 1)).toBe("Delivery charges");
    expect(read.tableName(table("heading"), 1)).toBe("Minimum order");
  });

  it("doesn't take a heading from inside another table or from after the table", () => {
    document.body.innerHTML = `
      <table id="layout"><tr><td><h2>Inside</h2></td><td>x</td></tr><tr><td>y</td><td>z</td></tr></table>
      <table id="t">${square}</table>
      <h2>After</h2>`;
    expect(read.tableName(table("t"), 2)).toBe("Table 2");
  });

  it("keeps a name to 80 characters", () => {
    document.body.innerHTML = `<table id="t"><caption>${"word ".repeat(30)}</caption>${square}</table>`;
    const name = read.tableName(table("t"), 1);
    expect(name.length).toBeLessThanOrEqual(80);
    expect(name.startsWith("word word")).toBe(true);
  });

  it("makes file names from table names", () => {
    expect(read.fileName("Wholesale prices, spring 2027", 1)).toBe("wholesale-prices-spring-2027");
    expect(read.fileName("££", 3)).toBe("table-3");
    expect(read.fileName("Prix d'été", 1)).toBe("prix-d-ete");
    expect(read.fileName("x".repeat(100), 1)).toBe("x".repeat(60));
    document.body.innerHTML = `<table id="t"><caption>Delivery charges</caption>${square}</table>`;
    expect(read.readTable(table("t"), 2)).toMatchObject({ name: "Delivery charges", fileName: "delivery-charges" });
  });

  it("numbers tables that would share a name or a file name, so each one can be told apart", () => {
    document.body.innerHTML = `
      <h2>Prices</h2>
      <table id="a">${square}</table>
      <table id="b">${square}</table>
      <table id="c"><caption>prices</caption>${square}</table>
      <table id="d"><caption>££</caption>${square}</table>
      <table id="e"><caption>££</caption>${square}</table>`;
    const tables = ["a", "b", "c", "d", "e"].map(table);
    const names = read.nameTables(tables);
    expect(names).toEqual([
      { name: "Prices", fileName: "prices" },
      { name: "Prices (2)", fileName: "prices-2" },
      { name: "prices (3)", fileName: "prices-3" },
      { name: "££", fileName: "table-4" },
      { name: "££ (2)", fileName: "table-5" },
    ]);
    expect(read.readTable(tables[1], 2, names[1])).toMatchObject({ name: "Prices (2)", fileName: "prices-2" });
  });

  it("a numbered table's name and file share one number, even when a file name has it already", () => {
    document.body.innerHTML = `
      <table id="a"><caption>Prices 2</caption>${square}</table>
      <table id="b"><caption>Prices</caption>${square}</table>
      <table id="c"><caption>Prices</caption>${square}</table>`;
    expect(read.nameTables(["a", "b", "c"].map(table))).toEqual([
      { name: "Prices 2", fileName: "prices-2" },
      { name: "Prices", fileName: "prices" },
      { name: "Prices (3)", fileName: "prices-3" },
    ]);
  });
});

describe("reading a table", () => {
  it("expands colspan and rowspan into a rectangular grid", () => {
    const data = (() => {
      document.body.innerHTML = `<table id="t">
        <tr><th>A</th><th>B</th><th>C</th></tr>
        <tr><td rowspan="2" colspan="2">M</td><td>1</td></tr>
        <tr><td>2</td></tr>
        <tr><td>x</td><td>y</td><td>z</td></tr></table>`;
      return read.readTable(table("t"), 1);
    })();
    expect(data.rows).toEqual([["A", "B", "C"], ["M", "M", "1"], ["M", "M", "2"], ["x", "y", "z"]]);
    expect(data.columns).toBe(3);
    expect(data.truncated).toBe(false);
  });

  it("rowspan=0 runs to the end of its row group", () => {
    expect(rowsOf(`
      <thead><tr><th>Group</th><th>Item</th></tr></thead>
      <tbody><tr><td rowspan="0">G1</td><td>a</td></tr><tr><td>b</td></tr><tr><td>c</td></tr><tr><td>d</td></tr></tbody>
      <tbody><tr><td>G2</td><td>e</td></tr></tbody>`)).toEqual([
      ["Group", "Item"], ["G1", "a"], ["G1", "b"], ["G1", "c"], ["G1", "d"], ["G2", "e"],
    ]);
  });

  it("a span stops at the end of its row group", () => {
    expect(rowsOf(`
      <thead><tr><th rowspan="3">Region</th><th>Price</th></tr></thead>
      <tbody><tr><td>North</td><td>£4</td></tr></tbody>`)).toEqual([["Region", "Price"], ["North", "£4"]]);
  });

  it("caps a span at 1,000", () => {
    const rows = rowsOf(`<tr><td rowspan="5000">s</td><td>0</td></tr>`
      + Array.from({ length: 1_100 }, (_, i) => `<tr><td>${i + 1}</td></tr>`).join(""));
    expect(read.LIMITS.span).toBe(1_000);
    expect(rows[999]).toEqual(["s", "999"]);
    expect(rows[1_000]).toEqual(["1000", ""]);
  });

  it("ragged rows are padded with empty strings", () => {
    expect(rowsOf("<tr><td>a</td><td>b</td><td>c</td></tr><tr><td>d</td></tr>")).toEqual([
      ["a", "b", "c"], ["d", "", ""],
    ]);
  });

  it("overlapping spans keep the first cell", () => {
    expect(rowsOf(`<tr><td>a</td><td rowspan="2">b</td><td>c</td></tr><tr><td colspan="3">d</td></tr>`)).toEqual([
      ["a", "b", "c"], ["d", "b", "d"],
    ]);
    // A cell whose place is taken by a span from above moves right, as browsers lay it out.
    expect(rowsOf(`<tr><td rowspan="2">a</td><td>b</td></tr><tr><td>c</td><td>d</td></tr>`)).toEqual([
      ["a", "b", ""], ["a", "c", "d"],
    ]);
  });

  it("treats a bad or zero colspan as 1", () => {
    expect(rowsOf(`<tr><td colspan="0">a</td><td colspan="x">b</td></tr><tr><td>c</td><td>d</td></tr>`)).toEqual([
      ["a", "b"], ["c", "d"],
    ]);
  });

  it("skips hidden rows", () => {
    expect(rowsOf(`
      <tr><td>a</td><td>1</td></tr>
      <tr hidden><td>b</td><td>2</td></tr>
      <tr style="display:none"><td>c</td><td>3</td></tr>
      <tr><td>d</td><td>4</td></tr>`)).toEqual([["a", "1"], ["d", "4"]]);
  });

  it("takes header rows from thead, else leading rows of th cells", () => {
    const headerRows = (html: string) => {
      document.body.innerHTML = `<table id="t">${html}</table>`;
      return read.readTable(table("t"), 1).headerRows;
    };
    expect(headerRows(`<thead><tr><th colspan="2">Prices</th></tr><tr><th>Item</th><th>Price</th></tr></thead>
      <tbody><tr><td>Pen</td><td>£1</td></tr></tbody>`)).toBe(2);
    expect(headerRows(`<tr><th>Item</th><th>Price</th></tr><tr><td>Pen</td><td>£1</td></tr>`)).toBe(1);
    expect(headerRows(`<tr><th>Item</th><th>Price</th></tr><tr><th>Pen</th><td>£1</td></tr>`)).toBe(1);
    expect(headerRows(`<tr><td>Pen</td><td>£1</td></tr><tr><th>Ink</th><th>£2</th></tr>`)).toBe(0);
  });

  it("cell text collapses whitespace, turns br and blocks into line breaks, and leaves out hidden text, scripts, styles and footnote markers", () => {
    document.body.innerHTML = `<table><tr>
      <td id="a">  Fountain
        Pen,<br>Teal<sup>[1]</sup> <span hidden>x</span><span style="display:none">y</span><script>z()</script><style>td{}</style></td>
      <td id="b">m<sup>2</sup>&nbsp;</td></tr>
      <tr><td id="c"><div>one</div><div> two </div></td><td id="d"><p>para</p>tail<br><br></td></tr></table>`;
    const text = (id: string) => read.cellText(document.getElementById(id)!);
    expect(text("a")).toBe("Fountain Pen,\nTeal");
    expect(text("b")).toBe("m2");
    expect(text("c")).toBe("one\ntwo");
    expect(text("d")).toBe("para\ntail");
  });

  it("a table inside a cell is listed on its own, and the outer cell keeps its text as lines", () => {
    document.body.innerHTML = `<table id="outer">
      <tr><th>Item</th><th>Options</th></tr>
      <tr><td>Shirt</td><td><h4>Sizes</h4><table id="inner"><tr><td>S</td><td>M</td></tr><tr><td>L</td><td>XL</td></tr></table></td></tr>
      </table>`;
    expect(read.findTables(document).map((t) => t.id)).toEqual(["outer", "inner"]);
    expect(read.readTable(table("outer"), 1).rows).toEqual([["Item", "Options"], ["Shirt", "Sizes\nS M\nL XL"]]);
    expect(read.readTable(table("inner"), 2)).toMatchObject({ name: "Sizes", rows: [["S", "M"], ["L", "XL"]] });
  });

  it("cuts a table at 10,000 rows and 200 columns and says so", () => {
    const tall = rowsOfData("<tr><td>a</td><td>b</td></tr>".repeat(10_001));
    expect(read.LIMITS.rows).toBe(10_000);
    expect(tall.rows).toHaveLength(10_000);
    expect(tall.truncated).toBe(true);

    const wide = rowsOfData(`<tr>${"<td>x</td>".repeat(201)}</tr>`.repeat(2));
    expect(read.LIMITS.columns).toBe(200);
    expect(wide.columns).toBe(200);
    expect(wide.rows[1]).toHaveLength(200);
    expect(wide.truncated).toBe(true);

    expect(rowsOfData(square).truncated).toBe(false);
  });
});

function rowsOfData(html: string): TableData {
  document.body.innerHTML = `<table id="t">${html}</table>`;
  return read.readTable(table("t"), 1);
}
