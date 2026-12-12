// @ts-check
// Turns a table's rows into a CSV file's text and into text that pastes into Excel or Google Sheets as a grid.
"use strict";

(() => {
  /**
   * A cell a spreadsheet would run as a formula gets a leading apostrophe, which makes it plain text. Numbers like -12
   * are left alone.
   * @param {string} cell
   * @returns {string}
   */
  function defuse(cell) {
    return /^[=+\-@\t\r]/.test(cell) && !TableExport.values.parseNumber(cell) ? `'${cell}` : cell;
  }

  /**
   * CSV as Excel opens it cleanly: UTF-8 with a byte-order mark, CRLF after every row, RFC 4180 quoting.
   * @param {string[][]} rows
   * @returns {string}
   */
  function toCsv(rows) {
    const field = (/** @type {string} */ cell) => {
      const safe = defuse(cell);
      return /[",\r\n\t]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
    };
    return `\uFEFF${rows.map((row) => `${row.map(field).join(",")}\r\n`).join("")}`;
  }

  /**
   * Tab-separated rows, for the clipboard: a paste into a spreadsheet cell fills the grid. Tabs and line breaks inside
   * a cell become spaces, so they can't break the grid.
   * @param {string[][]} rows
   * @returns {string}
   */
  function toTsv(rows) {
    return rows.map((row) => row.map((cell) => defuse(cell.replace(/[\t\r\n]+/g, " "))).join("\t")).join("\r\n");
  }

  globalThis.TableExport ??= /** @type {TableExportApi} */ ({});
  TableExport.text ??= { toCsv, toTsv, defuse };
})();
