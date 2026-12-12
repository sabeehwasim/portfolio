// @ts-check
// Finds the data tables on a page and reads each into a rectangular grid of text, as it looks on screen.
"use strict";

(() => {
  const LIMITS = { tables: 100, rows: 10_000, columns: 200, span: 1_000 };

  /** Elements that start a new line in a cell's text. */
  const BLOCKS = new Set([
    "address", "article", "aside", "blockquote", "caption", "dd", "details", "div", "dl", "dt", "fieldset", "figcaption",
    "figure", "footer", "form", "h1", "h2", "h3", "h4", "h5", "h6", "header", "hr", "legend", "li", "main", "nav", "ol",
    "p", "pre", "section", "summary", "table", "tr", "ul",
  ]);
  /** Elements whose content is never shown as text. */
  const UNSHOWN = new Set(["noscript", "script", "style", "template"]);
  /** A reference-style footnote marker, like "[1]" or "[a]". */
  const FOOTNOTE = /^\[\w{1,4}\]$/;
  const canCheckVisibility = typeof Element.prototype.checkVisibility === "function";

  /**
   * Whether the element is drawn on the page.
   * @param {Element} el
   * @returns {boolean}
   */
  function isRendered(el) {
    if (canCheckVisibility) {
      // checkVisibilityCSS is the same option's name before Chrome 121.
      if (el.checkVisibility({ visibilityProperty: true, checkVisibilityCSS: true })) return true;
      // An element with display: contents has no box of its own, but its children are drawn.
      return getComputedStyle(el).display === "contents" && (!el.parentElement || isRendered(el.parentElement));
    }
    // Without checkVisibility (as in jsdom): no hidden attribute or display: none on the way up, and not invisible.
    for (let node = /** @type {Element | null} */ (el); node; node = node.parentElement) {
      if (node.hasAttribute("hidden") || getComputedStyle(node).display === "none") return false;
    }
    const visibility = getComputedStyle(el).visibility;
    return visibility !== "hidden" && visibility !== "collapse";
  }

  /**
   * A cell's text as it reads on screen: line breaks kept, spaces collapsed, hidden parts and footnote markers left out.
   * @param {Element} cell
   * @returns {string}
   */
  function cellText(cell) {
    const lines = [""];
    const breakLine = () => {
      if (lines[lines.length - 1].trim() !== "") lines.push("");
    };
    /** @param {Node} node */
    const walk = (node) => {
      for (const child of node.childNodes) {
        if (child.nodeType === Node.TEXT_NODE) {
          lines[lines.length - 1] += /** @type {Text} */ (child).data;
          continue;
        }
        if (child.nodeType !== Node.ELEMENT_NODE) continue;
        const el = /** @type {Element} */ (child);
        const tag = el.localName;
        if (UNSHOWN.has(tag) || !isRendered(el)) continue;
        if (tag === "sup" && FOOTNOTE.test((el.textContent ?? "").trim())) continue;
        if (tag === "br") {
          lines.push("");
          continue;
        }
        const block = BLOCKS.has(tag);
        if (block) breakLine();
        // The cells of a row in a table inside this cell are kept apart by a space.
        else if (tag === "td" || tag === "th") lines[lines.length - 1] += " ";
        walk(el);
        if (block) breakLine();
      }
    };
    walk(cell);
    return lines.map((line) => line.replace(/\s+/g, " ").trim()).filter(Boolean).join("\n");
  }

  /**
   * A rowspan or colspan as browsers read it: a bad value is 1, and a rowspan of 0 (to the end of its row group) is
   * kept as 0.
   * @param {Element} cell
   * @param {"rowspan" | "colspan"} name
   * @returns {number}
   */
  function span(cell, name) {
    const n = parseInt(cell.getAttribute(name) ?? "", 10);
    if (Number.isNaN(n) || n < 0 || (n === 0 && name === "colspan")) return 1;
    return Math.min(n, LIMITS.span);
  }

  /**
   * Lays out the table's drawn rows as a browser does: each cell at the first free column of its row, filling every
   * slot its spans cover within its row group. A slot already filled keeps its first cell.
   * @param {HTMLTableElement} table
   */
  function layout(table) {
    /** @type {HTMLTableRowElement[]} */
    const rows = [];
    let truncated = false;
    for (const row of table.rows) {
      if (!isRendered(row)) continue;
      if (rows.length === LIMITS.rows) {
        truncated = true;
        break;
      }
      rows.push(row);
    }

    /** @type {Element[][]} */
    const slots = rows.map(() => []);
    let groupEnd = 0;
    rows.forEach((row, y) => {
      if (y >= groupEnd) {
        groupEnd = y + 1;
        while (groupEnd < rows.length && rows[groupEnd].parentElement === row.parentElement) groupEnd++;
      }
      let x = 0;
      for (const cell of row.cells) {
        while (slots[y][x]) x++;
        const width = span(cell, "colspan");
        const rowspan = span(cell, "rowspan");
        const height = Math.min(rowspan === 0 ? LIMITS.span : rowspan, groupEnd - y);
        for (let dy = 0; dy < height; dy++) {
          for (let dx = 0; dx < width; dx++) {
            if (x + dx >= LIMITS.columns) {
              truncated = true;
              break;
            }
            slots[y + dy][x + dx] ??= cell;
          }
        }
        x += width;
      }
    });

    const columns = Math.max(0, ...slots.map((row) => row.length));
    let headerRows = 0;
    while (headerRows < rows.length && rows[headerRows].parentElement?.localName === "thead") headerRows++;
    if (headerRows === 0) {
      const onlyHeaderCells = (/** @type {HTMLTableRowElement} */ row) =>
        row.cells.length > 0 && Array.from(row.cells).every((cell) => cell.localName === "th");
      while (headerRows < rows.length && onlyHeaderCells(rows[headerRows])) headerRows++;
    }
    return { slots, columns, headerRows, truncated };
  }

  /**
   * The nearest heading above the table that isn't inside a different table.
   * @param {HTMLTableElement} table
   * @returns {Element | null}
   */
  function headingAbove(table) {
    const headings = table.ownerDocument.querySelectorAll("h1, h2, h3, h4, h5, h6");
    for (let i = headings.length - 1; i >= 0; i--) {
      const heading = headings[i];
      if (!(table.compareDocumentPosition(heading) & Node.DOCUMENT_POSITION_PRECEDING)) continue;
      const inside = heading.closest("table");
      if (inside && !inside.contains(table)) continue;
      if (isRendered(heading)) return heading;
    }
    return null;
  }

  /**
   * The table's caption, label or nearest heading above it, else its position: "Table 3".
   * @param {HTMLTableElement} table
   * @param {number} position 1-based, in the list of tables found
   * @returns {string}
   */
  function tableName(table, position) {
    const doc = table.ownerDocument;
    const textOf = (/** @type {Element | null} */ el) => (el ? cellText(el) : "");
    const candidates = [
      () => textOf(table.caption),
      () => table.getAttribute("aria-label") ?? "",
      () => (table.getAttribute("aria-labelledby") ?? "").split(/\s+/).filter(Boolean)
        .map((id) => textOf(doc.getElementById(id))).join(" "),
      () => textOf(headingAbove(table)),
    ];
    for (const candidate of candidates) {
      // At most 80 characters, counted so an emoji isn't cut in half.
      const name = Array.from(candidate().replace(/\s+/g, " ").trim()).slice(0, 80).join("").trim();
      if (name) return name;
    }
    return `Table ${position}`;
  }

  /**
   * A file name, without its extension, from a table's name: "Wholesale prices, spring 2027" becomes
   * "wholesale-prices-spring-2027".
   * @param {string} name
   * @param {number} position
   * @returns {string}
   */
  function fileName(name, position) {
    const base = name.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
      .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "")
      .slice(0, 60).replace(/-+$/, "");
    return base || `table-${position}`;
  }

  /**
   * Names and file names for the tables found, in order. One another table already has gets a number, so two tables
   * under one heading become "Prices" and "Prices (2)", saved as prices and prices-2. The name and the file take the
   * same number, the first both are free with; a file name no other table has keeps no number.
   * @param {HTMLTableElement[]} tables
   * @returns {TableNaming[]}
   */
  function nameTables(tables) {
    const names = new Set();
    const files = new Set();
    return tables.map((table, i) => {
      const name = tableName(table, i + 1);
      const file = fileName(name, i + 1);
      const fileTaken = files.has(file);
      for (let n = 1; ; n++) {
        const numberedName = n === 1 ? name : `${name} (${n})`;
        const numberedFile = n === 1 || !fileTaken ? file : `${file}-${n}`;
        if (names.has(numberedName.toLowerCase()) || files.has(numberedFile)) continue;
        names.add(numberedName.toLowerCase());
        files.add(numberedFile);
        return { name: numberedName, fileName: numberedFile };
      }
    });
  }

  /**
   * A table as it will be exported.
   * @param {HTMLTableElement} table
   * @param {number} position 1-based, in the list of tables found
   * @param {TableNaming} [naming] its name from nameTables; without one, it's named on its own
   * @returns {TableData}
   */
  function readTable(table, position, naming) {
    const { slots, columns, headerRows, truncated } = layout(table);
    /** @type {Map<Element, string>} */
    const texts = new Map();
    const textOf = (/** @type {Element} */ cell) => {
      let text = texts.get(cell);
      if (text === undefined) {
        text = cellText(cell);
        texts.set(cell, text);
      }
      return text;
    };
    const rows = slots.map((row) => Array.from({ length: columns }, (_, x) => (row[x] ? textOf(row[x]) : "")));
    const name = naming?.name ?? tableName(table, position);
    return { name, fileName: naming?.fileName ?? fileName(name, position), rows, headerRows, columns, truncated };
  }

  /**
   * The page's data tables in page order: not layout tables, not hidden, at least 2 rows and 2 columns, and not this
   * extension's own.
   * @param {Document} doc
   * @returns {HTMLTableElement[]}
   */
  function findTables(doc) {
    /** @type {HTMLTableElement[]} */
    const found = [];
    for (const table of doc.querySelectorAll("table")) {
      if (found.length === LIMITS.tables) break;
      if (table.closest("[data-table-export]")) continue;
      const role = (table.getAttribute("role") ?? "").trim().split(/\s+/)[0].toLowerCase();
      if (role === "presentation" || role === "none" || !isRendered(table)) continue;
      const { slots, columns } = layout(table);
      if (slots.length >= 2 && columns >= 2) found.push(table);
    }
    return found;
  }

  globalThis.TableExport ??= /** @type {TableExportApi} */ ({});
  // Defined once per page: pressing the toolbar button again injects this file again.
  TableExport.read ??= { LIMITS, findTables, readTable, tableName, fileName, nameTables, cellText, isRendered };
})();
