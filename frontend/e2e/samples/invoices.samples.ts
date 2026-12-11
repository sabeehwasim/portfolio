import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { expect, type Page, test } from "@playwright/test";
import { freightTotals, HARBOR_PINE, NORTHBEAM, productTotals, VOGEL } from "./invoice-data";
import * as templates from "./invoice-templates";

/**
 * Writes the invoice demo's 6 sample PDFs into public/downloads/invoices, and the backend's test-only PDFs into
 * backend/tests/fixtures. Run it with `npm run samples:invoices` after changing a template or a sample.
 */

const SAMPLES = path.resolve(__dirname, "../../public/downloads/invoices");
const FIXTURES = path.resolve(__dirname, "../../../backend/tests/fixtures");
const MARGIN = { top: "18mm", right: "18mm", bottom: "18mm", left: "18mm" };

type Paper = { format: "Letter" | "A4"; footer?: string };

async function print(page: Page, html: string, file: string, { format, footer }: Paper) {
  await page.setContent(html, { waitUntil: "load" });
  await page.pdf({
    path: file,
    format,
    margin: MARGIN,
    printBackground: true,
    displayHeaderFooter: Boolean(footer),
    headerTemplate: "<span></span>",
    footerTemplate: footer ?? "<span></span>",
  });
}

/** The same bytes every run, so the damaged fixture only changes when this code does. */
function seededBytes(count: number, seed: number): Buffer {
  const bytes = Buffer.alloc(count);
  let state = seed >>> 0;
  for (let i = 0; i < count; i++) {
    state = (Math.imul(state, 1_664_525) + 1_013_904_223) >>> 0;
    bytes[i] = state >>> 24;
  }
  return bytes;
}

test("write the sample invoices and the backend's test PDFs", async ({ page }) => {
  await mkdir(SAMPLES, { recursive: true });
  await mkdir(FIXTURES, { recursive: true });

  for (const invoice of NORTHBEAM) {
    expect(productTotals(invoice, 6_625, invoice.totals.fees), invoice.number).toEqual(invoice.totals);
    await print(page, templates.northbeam(invoice), path.join(SAMPLES, invoice.file), { format: "Letter" });
  }
  for (const invoice of HARBOR_PINE) {
    const planted = invoice.number === "HP-88241" ? 1_000 : 0;
    const computed = freightTotals(invoice);
    expect({ ...computed, total: computed.total + planted }, invoice.number).toEqual(invoice.totals);
    await print(page, templates.harborPine(invoice), path.join(SAMPLES, invoice.file), {
      format: "Letter",
      footer: templates.HARBOR_FOOTER,
    });
  }
  for (const invoice of VOGEL) {
    expect(productTotals(invoice, 0, invoice.totals.fees), invoice.number).toEqual(invoice.totals);
    await print(page, templates.vogel(invoice), path.join(SAMPLES, invoice.file), { format: "A4" });
  }

  const letter: Paper = { format: "Letter" };
  await print(page, templates.brightline(), path.join(FIXTURES, "other-labelled.pdf"), letter);
  await print(page, templates.fenwick(), path.join(FIXTURES, "other-uk.pdf"), { format: "A4" });
  await print(page, templates.lumen(), path.join(FIXTURES, "other-eu.pdf"), { format: "A4" });
  await print(page, templates.receipt(), path.join(FIXTURES, "other-total-only.pdf"), letter);
  await print(page, templates.letter(), path.join(FIXTURES, "letter.pdf"), letter);
  await print(page, templates.northbeamNoTable(), path.join(FIXTURES, "northbeam-no-table.pdf"), letter);
  await print(page, templates.longDocument(11), path.join(FIXTURES, "long.pdf"), letter);

  // A "scan": a picture of the Brightline invoice and no text at all.
  await page.setViewportSize({ width: 816, height: 1056 });
  await page.setContent(templates.brightline(), { waitUntil: "load" });
  const picture = await page.screenshot({ fullPage: false });
  await print(page, templates.scan(picture.toString("base64")), path.join(FIXTURES, "scan.pdf"), letter);

  await writeFile(path.join(FIXTURES, "damaged.pdf"), Buffer.concat([Buffer.from("%PDF-1.7\n"), seededBytes(2_000, 2026)]));
  await writeFile(path.join(FIXTURES, "not-a-pdf.pdf"), "These are meeting notes, not an invoice.\n");
});
