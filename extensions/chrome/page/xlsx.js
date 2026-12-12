// @ts-check
// Writes a table as an Excel workbook (.xlsx): one sheet, text as text, real numbers as numbers in their own format,
// a bold frozen header and a filter.
"use strict";

(() => {
  const MAIN = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
  const RELATIONSHIPS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  const PACKAGE_RELATIONSHIPS = "http://schemas.openxmlformats.org/package/2006/relationships";
  const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
  // The most text Excel keeps in one cell; a longer cell makes Excel call the file damaged.
  const MAX_CELL = 32_767;
  // Characters XML 1.0 can't carry, and halves of emoji cut apart.
  const UNSAFE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]|[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g;

  /** @param {string} text */
  function escapeXml(text) {
    return text.replace(UNSAFE, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  /**
   * The column's letters: 0 is A, 25 is Z, 26 is AA.
   * @param {number} index
   */
  function columnName(index) {
    let name = "";
    for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) name = String.fromCharCode(65 + ((n - 1) % 26)) + name;
    return name;
  }

  /**
   * A sheet name Excel accepts: at most 31 characters, none of []:*?/\, no apostrophe at either end, not "History".
   * Excel counts UTF-16 units, so an emoji counts as two; one is never cut in half.
   * @param {string} name
   * @returns {string}
   */
  function sheetName(name) {
    const tidy = (/** @type {string} */ text) => text.replace(/\s+/g, " ").trim().replace(/^'+|'+$/g, "").trim();
    let cut = "";
    for (const character of tidy(name.replace(/[\u0000-\u001F[\]:*?/\\]/g, ""))) {
      if (cut.length + character.length > 31) break;
      cut += character;
    }
    const clean = tidy(cut);
    if (!clean) return "Table";
    return /^history$/i.test(clean) ? "History table" : clean;
  }

  /**
   * @param {TableData} table
   * @returns {Uint8Array<ArrayBuffer>}
   */
  function buildXlsx(table) {
    const { rows, headerRows, columns } = table;
    /** Number formats in the order first used; a format's style is 2 + its index (0 is plain, 1 the bold header). */
    /** @type {string[]} */
    const formats = [];
    const styleOf = (/** @type {string} */ format) => {
      if (!formats.includes(format)) formats.push(format);
      return 2 + formats.indexOf(format);
    };

    const sheetRows = rows.map((row, y) => {
      const cells = row.map((cellText, x) => {
        const text = cellText.slice(0, MAX_CELL);
        if (!text) return "";
        const ref = `${columnName(x)}${y + 1}`;
        const header = y < headerRows;
        const number = header ? null : TableExport.values.parseNumber(text);
        if (number) return `<c r="${ref}" s="${styleOf(number.format)}"><v>${number.value}</v></c>`;
        const space = /^\s|\s$|\n/.test(text) ? ' xml:space="preserve"' : "";
        return `<c r="${ref}" t="inlineStr"${header ? ' s="1"' : ""}><is><t${space}>${escapeXml(text)}</t></is></c>`;
      });
      return `<row r="${y + 1}">${cells.join("")}</row>`;
    });

    const widths = Array.from({ length: columns }, (_, x) => {
      let longest = 0;
      for (const row of rows) for (const line of (row[x] ?? "").split("\n")) longest = Math.max(longest, line.length);
      return Math.min(60, Math.max(8, longest + 2));
    });
    const last = `${columnName(columns - 1)}${rows.length}`;
    const filter = headerRows === 1;
    const pane = headerRows > 0
      ? `<pane ySplit="${headerRows}" topLeftCell="A${headerRows + 1}" activePane="bottomLeft" state="frozen"/>`
      : "";
    const cols = widths.map((width, i) => `<col min="${i + 1}" max="${i + 1}" width="${width}" customWidth="1"/>`);
    const sheet = `${HEAD}<worksheet xmlns="${MAIN}"><dimension ref="A1:${last}"/>`
      + `<sheetViews><sheetView workbookViewId="0">${pane}</sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/>`
      + `<cols>${cols.join("")}</cols><sheetData>${sheetRows.join("")}</sheetData>`
      + `${filter ? `<autoFilter ref="A1:${last}"/>` : ""}</worksheet>`;

    // The filter's range, which Excel keeps as a hidden name: 'Sheet name'!$A$1:$G$11.
    const name = sheetName(table.name);
    const range = `'${name.replaceAll("'", "''")}'!$A$1:$${columnName(columns - 1)}$${rows.length}`;
    const definedNames = filter
      ? `<definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">${escapeXml(range)}</definedName></definedNames>`
      : "";
    const workbook = `${HEAD}<workbook xmlns="${MAIN}" xmlns:r="${RELATIONSHIPS}">`
      + `<sheets><sheet name="${escapeXml(name)}" sheetId="1" r:id="rId1"/></sheets>${definedNames}</workbook>`;

    const numFmts = formats.map((format, i) => `<numFmt numFmtId="${164 + i}" formatCode="${escapeXml(format)}"/>`);
    const xfs = [
      '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>',
      '<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>',
      ...formats.map((_, i) => `<xf numFmtId="${164 + i}" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>`),
    ];
    const font = (/** @type {string} */ bold) => `<font>${bold}<sz val="11"/><name val="Calibri"/><family val="2"/></font>`;
    const styles = `${HEAD}<styleSheet xmlns="${MAIN}">`
      + (numFmts.length ? `<numFmts count="${numFmts.length}">${numFmts.join("")}</numFmts>` : "")
      + `<fonts count="2">${font("")}${font("<b/>")}</fonts>`
      + '<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>'
      + '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>'
      + '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
      + `<cellXfs count="${xfs.length}">${xfs.join("")}</cellXfs>`
      + '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';

    const type = (/** @type {string} */ part) => `application/vnd.openxmlformats-officedocument.spreadsheetml.${part}+xml`;
    const contentTypes = `${HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">`
      + '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
      + '<Default Extension="xml" ContentType="application/xml"/>'
      + `<Override PartName="/xl/workbook.xml" ContentType="${type("sheet.main")}"/>`
      + `<Override PartName="/xl/worksheets/sheet1.xml" ContentType="${type("worksheet")}"/>`
      + `<Override PartName="/xl/styles.xml" ContentType="${type("styles")}"/>`
      + "</Types>";
    const relationship = (/** @type {string} */ id, /** @type {string} */ kind, /** @type {string} */ target) =>
      `<Relationship Id="${id}" Type="${RELATIONSHIPS}/${kind}" Target="${target}"/>`;
    const rootRelationships = `${HEAD}<Relationships xmlns="${PACKAGE_RELATIONSHIPS}">`
      + `${relationship("rId1", "officeDocument", "xl/workbook.xml")}</Relationships>`;
    const workbookRelationships = `${HEAD}<Relationships xmlns="${PACKAGE_RELATIONSHIPS}">`
      + relationship("rId1", "worksheet", "worksheets/sheet1.xml") + relationship("rId2", "styles", "styles.xml")
      + "</Relationships>";

    const encoder = new TextEncoder();
    return TableExport.zip.zipStored([
      { name: "[Content_Types].xml", data: encoder.encode(contentTypes) },
      { name: "_rels/.rels", data: encoder.encode(rootRelationships) },
      { name: "xl/workbook.xml", data: encoder.encode(workbook) },
      { name: "xl/_rels/workbook.xml.rels", data: encoder.encode(workbookRelationships) },
      { name: "xl/styles.xml", data: encoder.encode(styles) },
      { name: "xl/worksheets/sheet1.xml", data: encoder.encode(sheet) },
    ]);
  }

  globalThis.TableExport ??= /** @type {TableExportApi} */ ({});
  TableExport.xlsx ??= { sheetName, buildXlsx };
})();
