import { type BrowserContext, test as base } from "@playwright/test";

export { expect } from "@playwright/test";

const onPreview = !!process.env.BASE_URL;
const bypass = process.env.VERCEL_BYPASS;
let visitors = 0;

/**
 * Request headers for one simulated visitor. Locally each visitor gets its own network address,
 * so the per-network demo start limit (10 an hour) never trips across tests. Vercel replaces
 * x-forwarded-for with the real address, so previews skip it and send the protection bypass.
 */
function visitorHeaders(workerIndex: number): Record<string, string> {
  if (onPreview) return bypass ? { "x-vercel-protection-bypass": bypass } : {};
  visitors += 1;
  return { "x-forwarded-for": `198.18.${workerIndex % 250}.${(visitors % 250) + 1}` };
}

// Fixture callbacks are named `provide` rather than Playwright's usual `use`: the React hooks
// lint rule reads any `use(...)` call as a hook.
export const test = base.extend<{ newVisitor: () => Promise<BrowserContext> }>({
  extraHTTPHeaders: async ({}, provide, testInfo) => {
    await provide(visitorHeaders(testInfo.workerIndex));
  },
  /** Another browser context, as a second visitor with an address of their own. */
  newVisitor: async ({ browser, baseURL }, provide, testInfo) => {
    const contexts: BrowserContext[] = [];
    await provide(async () => {
      const context = await browser.newContext({ baseURL, extraHTTPHeaders: visitorHeaders(testInfo.workerIndex) });
      contexts.push(context);
      return context;
    });
    for (const context of contexts) await context.close();
  },
});
