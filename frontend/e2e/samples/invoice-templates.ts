import type { FreightInvoice, ProductInvoice } from "./invoice-data";

/**
 * HTML for every generated PDF. Chromium prints these through Playwright. A few rules keep the text easy to
 * read back with pdfplumber:
 * - no ligatures;
 * - numbers right-aligned under right-aligned headers;
 * - cells aligned to the top, so a wrapped description's first line shares a text line with its row;
 * - hyphenated words that never break across lines.
 */

const esc = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Hyphenated words stay whole, so a wrapped description reads back as it was written. */
const words = (text: string) =>
  esc(text)
    .split(" ")
    .map((word) => (word.includes("-") ? `<span class="nw">${word}</span>` : word))
    .join(" ");

const group = (digits: string, mark: string) => digits.replace(/\B(?=(\d{3})+(?!\d))/g, mark);

function split(cents: number) {
  const abs = Math.abs(cents);
  return { whole: String(Math.floor(abs / 100)), fraction: String(abs % 100).padStart(2, "0") };
}

/** `1,309.95`, `$1,467.14`, and `(21.60)` for a credit. */
export function usMoney(cents: number, dollar = false): string {
  const { whole, fraction } = split(cents);
  const text = `${dollar ? "$" : ""}${group(whole, ",")}.${fraction}`;
  return cents < 0 ? `(${text})` : text;
}

/** `1.771,00`, or `1.771,00 €` with the sign. */
export function euMoney(cents: number, euro = false): string {
  const { whole, fraction } = split(cents);
  return `${cents < 0 ? "-" : ""}${group(whole, ".")},${fraction}${euro ? " €" : ""}`;
}

const usCount = (n: number) => group(String(n), ",");
const euCount = (n: number) => group(String(n), ".");
const kg = (tenths: number) => `${Math.floor(tenths / 10)}.${tenths % 10}`;

const BASE_CSS = `
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  body { font-variant-ligatures: none; line-height: 1.35; }
  table { border-collapse: collapse; }
  thead { display: table-header-group; }
  tr { break-inside: avoid; }
  th, td { vertical-align: top; text-align: left; }
  .num { text-align: right; white-space: nowrap; }
  .nw { white-space: nowrap; }
`;

function page(title: string, css: string, body: string): string {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(title)}</title>
<style>${BASE_CSS}${css}</style></head><body>${body}</body></html>`;
}

// Northbeam Packaging Co.: a corporate invoice in navy, Arial.

const NORTHBEAM_CSS = `
  body { font-family: Arial, Helvetica, sans-serif; font-size: 9.5pt; color: #1c2733; }
  .top { display: flex; justify-content: space-between; align-items: flex-start; border-top: 6px solid #1f3a5f; padding-top: 16px; }
  .brand { display: flex; gap: 12px; align-items: flex-start; }
  .mark { width: 34px; height: 34px; background: #1f3a5f; display: grid; place-items: center; }
  .mark span { width: 16px; height: 16px; border: 3px solid #f2b134; border-radius: 50%; }
  .name { font-size: 15pt; font-weight: 700; color: #1f3a5f; margin-bottom: 3px; }
  .muted { color: #5b6b7c; }
  .title { font-size: 24pt; color: #8193a8; }
  .meta { display: flex; justify-content: space-between; margin: 30px 0 24px; }
  .label { font-size: 8pt; font-weight: 700; color: #5b6b7c; margin-bottom: 3px; }
  .fields th { font-weight: 700; color: #5b6b7c; padding: 2px 16px 2px 0; }
  .fields td { padding: 2px 0; }
  .items { width: 100%; }
  .items th { background: #e6ecf3; color: #1f3a5f; padding: 7px 8px; border-bottom: 1.5px solid #1f3a5f; }
  .items td { padding: 7px 8px; border-bottom: 0.75px solid #d5dde6; }
  .totals { width: 270px; margin: 16px 0 0 auto; }
  .totals th { font-weight: normal; padding: 3px 8px; }
  .totals td { padding: 3px 8px; }
  .totals .grand th, .totals .grand td { font-weight: 700; font-size: 11pt; color: #1f3a5f; border-top: 1.5px solid #1f3a5f; padding-top: 7px; }
  footer { margin-top: 40px; padding-top: 10px; border-top: 0.75px solid #d5dde6; font-size: 8.5pt; color: #5b6b7c; }
`;

function northbeamHeader(number: string, date: string, due: string): string {
  return `
  <div class="top">
    <div class="brand">
      <div class="mark"><span></span></div>
      <div><div class="name">Northbeam Packaging Co.</div><div class="muted">410 Ferry Street</div><div class="muted">Newark, NJ 07105</div></div>
    </div>
    <div class="title">Invoice</div>
  </div>
  <div class="meta">
    <div><div class="label">Bill to</div><div>Dotwell</div><div>Brooklyn, NY</div></div>
    <table class="fields">
      <tr><th>Invoice #</th><td>${esc(number)}</td></tr>
      <tr><th>Invoice date</th><td>${esc(date)}</td></tr>
      <tr><th>Due date</th><td>${esc(due)}</td></tr>
      <tr><th>Terms</th><td>Net 30</td></tr>
    </table>
  </div>`;
}

const NORTHBEAM_HEAD = `<thead><tr><th>Item #</th><th>Description</th><th class="num">Qty</th><th class="num">Unit price</th><th class="num">Amount</th></tr></thead>`;

export function northbeam(invoice: ProductInvoice): string {
  const rows = invoice.lines
    .map(
      (line) => `<tr><td class="nw">${esc(line.code)}</td><td>${words(line.description)}</td>
        <td class="num">${usCount(line.quantity)}</td><td class="num">${usMoney(line.unitPrice)}</td>
        <td class="num">${usMoney(line.quantity * line.unitPrice)}</td></tr>`,
    )
    .join("");
  const { subtotal, tax, fees, total } = invoice.totals;
  return page(
    `Invoice ${invoice.number}, Northbeam Packaging Co.`,
    NORTHBEAM_CSS,
    `${northbeamHeader(invoice.number, invoice.date, invoice.due)}
  <table class="items">${NORTHBEAM_HEAD}<tbody>${rows}</tbody></table>
  <table class="totals">
    <tr><th>Subtotal</th><td class="num">${usMoney(subtotal)}</td></tr>
    <tr><th>Sales tax (6.625%)</th><td class="num">${usMoney(tax)}</td></tr>
    <tr><th>Shipping</th><td class="num">${usMoney(fees)}</td></tr>
    <tr class="grand"><th>Total due</th><td class="num">${usMoney(total, true)}</td></tr>
  </table>
  <footer>Please pay by ACH or check within 30 days. Thank you for your business.</footer>`,
  );
}

/** A Northbeam invoice whose table holds no rows: the reader should say it couldn't read the lines. */
export function northbeamNoTable(): string {
  return page(
    "Invoice NB-24190, Northbeam Packaging Co.",
    NORTHBEAM_CSS,
    `${northbeamHeader("NB-24190", "December 18, 2026", "January 17, 2027")}
  <table class="items">${NORTHBEAM_HEAD}<tbody></tbody></table>
  <p style="margin-top: 18px">See attached statement.</p>`,
  );
}

// Harbor & Pine Freight: a typewriter letterhead and a long shipment log, Courier New and Arial.

const HARBOR_CSS = `
  body { font-family: Arial, Helvetica, sans-serif; font-size: 9pt; color: #1e261f; }
  .letterhead { font-family: "Courier New", Courier, monospace; border-bottom: 2px solid #23412f; padding-bottom: 12px; }
  .letterhead .name { font-size: 18pt; font-weight: 700; color: #23412f; }
  .letterhead .line { font-size: 9.5pt; }
  .meta { display: flex; justify-content: space-between; margin: 22px 0 20px; }
  .label { font-weight: 700; margin-bottom: 2px; }
  .fields th { font-weight: 700; padding: 1.5px 14px 1.5px 0; }
  .fields td { padding: 1.5px 0; }
  .items { width: 100%; }
  .items th { padding: 5px 6px; border-top: 1.5px solid #23412f; border-bottom: 1.5px solid #23412f; }
  .items td { padding: 3.5px 6px; }
  .items tbody tr:nth-child(even) td { background: #eef3ee; }
  .totals { width: 250px; margin: 14px 0 0 auto; }
  .totals th { font-weight: normal; padding: 3px 6px; }
  .totals td { padding: 3px 6px; }
  .totals .grand th, .totals .grand td { font-weight: 700; font-size: 10.5pt; border-top: 1.5px solid #23412f; padding-top: 6px; }
  .note { margin-top: 26px; font-size: 8.5pt; color: #4c5a4f; }
`;

export function harborPine(invoice: FreightInvoice): string {
  const rows = invoice.shipments
    .map(
      (s) => `<tr><td>${s.date}</td><td class="nw">${s.reference}</td><td>${esc(s.route)}</td>
        <td class="num">${kg(s.weightTenths)}</td><td class="num">${usMoney(s.charge)}</td></tr>`,
    )
    .join("");
  const { subtotal, fees, total } = invoice.totals;
  return page(
    `Invoice ${invoice.number}, Harbor & Pine Freight`,
    HARBOR_CSS,
    `<div class="letterhead">
    <div class="name">Harbor &amp; Pine Freight</div>
    <div class="line">88 Columbia Street, Brooklyn, NY 11201</div>
    <div class="line">Parcel pick-ups and pallet runs across the five boroughs</div>
  </div>
  <div class="meta">
    <div><div class="label">Bill to</div><div>Dotwell</div><div>Brooklyn, NY</div><div>Account DOTW-0117</div></div>
    <table class="fields">
      <tr><th>Invoice No.</th><td>${invoice.number}</td></tr>
      <tr><th>Date</th><td>${invoice.date}</td></tr>
      <tr><th>Payment due</th><td>${invoice.due}</td></tr>
      <tr><th>Period</th><td>${invoice.period}</td></tr>
    </table>
  </div>
  <table class="items">
    <thead><tr><th>Date</th><th>Reference</th><th>Route</th><th class="num">Weight (kg)</th><th class="num">Charge</th></tr></thead>
    <tbody>${rows}</tbody>
  </table>
  <table class="totals">
    <tr><th>Subtotal</th><td class="num">${usMoney(subtotal)}</td></tr>
    <tr><th>Fuel surcharge (12%)</th><td class="num">${usMoney(fees)}</td></tr>
    <tr class="grand"><th>Total</th><td class="num">${usMoney(total, true)}</td></tr>
  </table>
  <div class="note">Charges are per pick-up. Weights are as scanned at our Red Hook depot.</div>`,
  );
}

/** Harbor & Pine numbers its pages in the footer, which the reader has to step over. */
export const HARBOR_FOOTER = `<div style="width: 100%; font: 8px Arial, Helvetica, sans-serif; color: #4c5a4f; text-align: center;">Page <span class="pageNumber"></span> of <span class="totalPages"></span></div>`;

// Papeterie Vogel GmbH: a German stationer invoicing in euros, Georgia.

const VOGEL_CSS = `
  body { font-family: Georgia, "Times New Roman", serif; font-size: 9.5pt; color: #2a2520; }
  header { border-bottom: 1px solid #b08d4c; padding-bottom: 10px; }
  .name { font-size: 19pt; letter-spacing: 0.3px; }
  .addr { font-size: 8.5pt; color: #6d6458; margin-top: 3px; }
  .meta { display: flex; justify-content: space-between; margin: 26px 0 6px; }
  .fields th { font-weight: normal; font-style: italic; color: #6d6458; padding: 2px 16px 2px 0; }
  .fields td { padding: 2px 0; }
  h1 { font-weight: normal; font-size: 16pt; margin: 22px 0 12px; }
  .items { width: 100%; }
  .items th { font-weight: normal; font-style: italic; color: #6d6458; padding: 6px 6px; border-bottom: 1px solid #b08d4c; }
  .items td { padding: 6px 6px; border-bottom: 0.5px solid #e2d8c6; }
  .items .desc { width: 46%; }
  .totals { width: 300px; margin: 16px 0 0 auto; }
  .totals th { font-weight: normal; padding: 3px 6px; }
  .totals td { padding: 3px 6px; }
  .totals .grand th, .totals .grand td { font-weight: 700; border-top: 1px solid #b08d4c; padding-top: 6px; }
  footer { margin-top: 36px; font-size: 8.5pt; color: #6d6458; }
`;

export function vogel(invoice: ProductInvoice): string {
  const rows = invoice.lines
    .map(
      (line, index) => `<tr><td>${index + 1}</td><td class="nw">${esc(line.code)}</td><td class="desc">${words(line.description)}</td>
        <td class="num">${euCount(line.quantity)}</td><td class="num">${euMoney(line.unitPrice)}</td>
        <td class="num">${euMoney(line.quantity * line.unitPrice)}</td></tr>`,
    )
    .join("");
  const { subtotal, tax, fees, total } = invoice.totals;
  const carrier = "DHL Express";
  return page(
    `Invoice ${invoice.number}, Papeterie Vogel GmbH`,
    VOGEL_CSS,
    `<header>
    <div class="name">Papeterie Vogel GmbH</div>
    <div class="addr">Karl-Heine-Straße 18, 04229 Leipzig, Germany</div>
  </header>
  <div class="meta">
    <div><div>Dotwell</div><div>Brooklyn, NY</div><div>USA</div></div>
    <table class="fields">
      <tr><th>Invoice No.</th><td>${invoice.number}</td></tr>
      <tr><th>Invoice date</th><td>${invoice.date}</td></tr>
      <tr><th>Due date</th><td>${invoice.due}</td></tr>
      <tr><th>Customer No.</th><td>K-10233</td></tr>
    </table>
  </div>
  <h1>Invoice</h1>
  <table class="items">
    <thead><tr><th>Pos.</th><th>Art.-Nr.</th><th class="desc">Description</th><th class="num">Qty</th><th class="num">Unit price</th><th class="num">Amount</th></tr></thead>
    <tbody>${rows}</tbody>
  </table>
  <table class="totals">
    <tr><th>Net amount</th><td class="num">${euMoney(subtotal, true)}</td></tr>
    <tr><th>VAT 0% (export outside the EU)</th><td class="num">${euMoney(tax, true)}</td></tr>
    <tr><th>Shipping (${carrier})</th><td class="num">${euMoney(fees, true)}</td></tr>
    <tr class="grand"><th>Total amount</th><td class="num">${euMoney(total, true)}</td></tr>
  </table>
  <footer>Payment by bank transfer within 30 days, quoting the invoice number. Thank you for your order.</footer>`,
  );
}

// Test-only PDFs from other suppliers, for the reader's label rules (option B).

const PLAIN_CSS = `
  body { font-family: Arial, Helvetica, sans-serif; font-size: 10pt; color: #222; }
  h1 { font-size: 18pt; margin: 18px 0 12px; }
  p { margin: 3px 0; }
  table { margin: 16px 0; width: 100%; }
  th, td { padding: 4px 6px; border-bottom: 0.75px solid #ccc; }
  .right { margin-left: auto; width: 260px; }
`;

export function brightline(): string {
  return page(
    "Invoice BPS-1093",
    PLAIN_CSS,
    `<p><strong>Brightline Print Studio</strong></p>
  <p>1520 Spring Garden Street, Philadelphia, PA 19130</p>
  <h1>INVOICE</h1>
  <p>Invoice Number: BPS-1093</p>
  <p>Invoice Date: November 18, 2026</p>
  <p>Due Date: December 18, 2026</p>
  <p>Bill to: Dotwell, Brooklyn, NY</p>
  <table>
    <thead><tr><th>Service</th><th class="num">Hours</th><th class="num">Rate</th><th class="num">Line total</th></tr></thead>
    <tbody>
      <tr><td>Catalogue layout, 24 pages</td><td class="num">16</td><td class="num">55.00</td><td class="num">880.00</td></tr>
      <tr><td>Proof rounds</td><td class="num">4</td><td class="num">65.00</td><td class="num">260.00</td></tr>
    </tbody>
  </table>
  <table class="right">
    <tr><td>Subtotal</td><td class="num">$1,140.00</td></tr>
    <tr><td>Tax</td><td class="num">$0.00</td></tr>
    <tr><td><strong>Total Due</strong></td><td class="num"><strong>$1,140.00</strong></td></tr>
  </table>`,
  );
}

export function fenwick(): string {
  return page(
    "Invoice 4471",
    PLAIN_CSS,
    `<p><strong>Fenwick &amp; Hale Ltd</strong></p>
  <p>14 Dale Street, Manchester M1 1JW, United Kingdom</p>
  <h1>Invoice</h1>
  <p>Invoice no. 4471</p>
  <p>Date of issue: 13/11/2026</p>
  <p>Customer: Dotwell, Brooklyn, NY</p>
  <table>
    <thead><tr><th>Description</th><th class="num">Price</th></tr></thead>
    <tbody><tr><td>Shelf talkers, printed both sides, pack of 250</td><td class="num">£75.00</td></tr></tbody>
  </table>
  <table class="right">
    <tr><td>Subtotal</td><td class="num">£75.00</td></tr>
    <tr><td>VAT (20%)</td><td class="num">£15.00</td></tr>
    <tr><td><strong>Amount due</strong></td><td class="num"><strong>£90.00</strong></td></tr>
  </table>
  <p>Payment terms: 30 days.</p>`,
  );
}

export function lumen(): string {
  return page(
    "Invoice 2026/118",
    PLAIN_CSS,
    `<p><strong>Studio Lumen BV</strong></p>
  <p>Van Vollenhovenstraat 9, 3016 BE Rotterdam, Netherlands</p>
  <h1>Invoice</h1>
  <p>Invoice # 2026/118</p>
  <p>Invoice date 28.11.2026</p>
  <table>
    <thead><tr><th>Work</th><th class="num">Amount</th></tr></thead>
    <tbody>
      <tr><td>Product photography, two shoot days</td><td class="num">1.600,00</td></tr>
      <tr><td>Retouching, 38 images</td><td class="num">459,24</td></tr>
    </tbody>
  </table>
  <table class="right">
    <tr><td>Net</td><td class="num">2.059,24</td></tr>
    <tr><td>Total VAT</td><td class="num">432,44</td></tr>
  </table>
  <div style="margin-left: auto; width: 260px; padding: 4px 6px; font-weight: 700">
    <div>Grand total</div>
    <div style="text-align: right; margin-top: 8px">EUR 2.491,68</div>
  </div>`,
  );
}

export function receipt(): string {
  return page(
    "Receipt",
    PLAIN_CSS,
    `<h1>Receipt</h1>
  <p>Paper Moon Market</p>
  <p>Thank you for your order.</p>
  <table>
    <tbody>
      <tr><td>Linen tote bags, natural, pack of 20</td><td class="num">$180.00</td></tr>
      <tr><td>Cotton twine, 6 spools</td><td class="num">$120.00</td></tr>
    </tbody>
  </table>
  <p style="text-align: right"><strong>Total: $300.00</strong></p>`,
  );
}

export function letter(): string {
  return page(
    "A letter",
    PLAIN_CSS + "p { margin: 0 0 12px; max-width: 520px; line-height: 1.5; }",
    `<p>Dear Dotwell team,</p>
  <p>Thank you for joining the winter makers' market. Visitors kept stopping at your stand to leaf through the
  planners, and several asked where they could find you after the market closed.</p>
  <p>We would love to have you back in the spring. Stands will be laid out along the river again, with more room
  between them and better light in the afternoon.</p>
  <p>With warm wishes from everyone at the market.</p>`,
  );
}

/** Every page but the last breaks, so the PDF has exactly `pages` pages. */
export function longDocument(pages: number): string {
  const sections = Array.from({ length: pages }, (_, i) =>
    `<section style="${i < pages - 1 ? "break-after: page;" : ""}"><p>Page ${i + 1}</p></section>`,
  ).join("");
  return page("A long document", PLAIN_CSS, sections);
}

/** A page holding nothing but a picture of an invoice, the way a scanner makes one. */
export function scan(pngBase64: string): string {
  return page("Scan", "img { display: block; width: 100%; }", `<img alt="" src="data:image/png;base64,${pngBase64}">`);
}
