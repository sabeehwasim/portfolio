// Draws the Chrome extension's toolbar and store icons from extensions/chrome/icons/icon.svg, at the sizes Chrome asks
// for, with Playwright's Chromium: `node scripts/make-extension-icons.mjs`. The PNGs are committed; run it again only
// after changing the SVG.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const SIZES = [16, 32, 48, 128];
const icons = new URL("../../extensions/chrome/icons/", import.meta.url);
const svg = readFileSync(new URL("icon.svg", icons), "utf8");

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ deviceScaleFactor: 1 });
  for (const size of SIZES) {
    await page.setViewportSize({ width: size, height: size });
    await page.setContent(
      `<body style="margin:0">${svg.replace("<svg ", `<svg width="${size}" height="${size}" style="display:block" `)}</body>`,
    );
    const path = fileURLToPath(new URL(`icon-${size}.png`, icons));
    await page.screenshot({ path, omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } });
    console.log(`wrote ${path}`);
  }
} finally {
  await browser.close();
}
