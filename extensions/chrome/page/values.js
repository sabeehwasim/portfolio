// @ts-check
// Decides which cells are real numbers, so Excel gets numbers it can add up, shown the way the page showed them.
"use strict";

(() => {
  // An optional minus, an optional currency sign, digits with commas only in groups of three, decimals, a percent sign.
  const NUMBER = /^([-−])?([£$€])?(\d{1,3}(?:,\d{3})+|\d+)?(\.\d+)?(%)?$/;
  // Spreadsheets keep 15 significant digits; a longer number, such as an account number, would come back changed.
  const MAX_DIGITS = 15;

  /**
   * The cell's text as a number with a matching Excel format, or null when it should stay text.
   * @param {string} text
   * @returns {ParsedNumber | null}
   */
  function parseNumber(text) {
    const match = NUMBER.exec(text.trim());
    if (!match) return null;
    const [, minus, currency, whole = "", decimals = "", percent] = match;
    const digits = whole.replaceAll(",", "");
    if ((!digits && !decimals) || (currency && percent)) return null;
    // "007" is a code, not seven.
    if (digits.length > 1 && digits.startsWith("0")) return null;
    if ((digits + decimals.slice(1)).replace(/^0+/, "").length > MAX_DIGITS) return null;

    const format = (currency ? `"${currency}"#,##0` : whole.includes(",") ? "#,##0" : "0")
      + (decimals ? `.${"0".repeat(decimals.length - 1)}` : "")
      + (percent ? "%" : "");
    // Written with an exponent rather than divided, so 1.1% is 0.011 and not 0.011000000000000001.
    const value = Number(`${minus ? "-" : ""}${digits || "0"}${decimals}${percent ? "e-2" : ""}`);
    return { value: value === 0 ? 0 : value, format };
  }

  globalThis.TableExport ??= /** @type {TableExportApi} */ ({});
  TableExport.values ??= { parseNumber };
})();
