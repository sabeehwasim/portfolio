// @ts-check
// Turns a table's rows into a CSV file's text and into text that pastes into Excel or Google Sheets as a grid.
"use strict";

(() => {
  /**
   * A cell a spreadsheet would run as a formula gets a leading apostrophe, which makes it plain text. What can't run
   * keeps its text, since the apostrophe would show: a sign on its own ("-" for no value), a number such as -12, and
   * a plus before a number, such as a goal difference of +12.
   * @param {string} cell
   * @returns {string}
   */
  function defuse(cell) {
    if (!/^[=+\-@\t\r]/.test(cell)) return cell;
    const { parseNumber } = TableExport.values;
    const harmless = /^[-+]$/.test(cell)
      || parseNumber(cell) !== null
      || (/^\+[\d.£$€]/.test(cell) && parseNumber(cell.slice(1)) !== null);
    return harmless ? cell : `'${cell}`;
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
   * a cell become spaces, so they can't break the grid; a cell that starts with a double quote is quoted, as a
   * spreadsheet reads a leading quote as the start of a quoted cell.
   * @param {string[][]} rows
   * @returns {string}
   */
  function toTsv(rows) {
    const field = (/** @type {string} */ cell) => {
      const safe = defuse(cell.replace(/[\t\r\n]+/g, " "));
      return safe.startsWith('"') ? `"${safe.replaceAll('"', '""')}"` : safe;
    };
    return rows.map((row) => row.map(field).join("\t")).join("\r\n");
  }

  globalThis.TableExport ??= /** @type {TableExportApi} */ ({});
  TableExport.text ??= { toCsv, toTsv, defuse };
})();
