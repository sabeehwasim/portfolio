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

/**
 * Vercel adds its toolbar, a script and a frame from vercel.live, to preview deployments, never to the live site.
 * Previews answer its requests with nothing, so the bypass header, which goes with every request, stays on the site,
 * and a test that waits for the network to go quiet doesn't wait on Vercel's frame. An empty answer rather than a
 * refusal, so the page logs no error for it.
 */
async function leaveOutVercelToolbar(context: BrowserContext): Promise<void> {
  if (!onPreview) return;
  await context.route(/^https:\/\/vercel\.live\//, (route) =>
    route.fulfill({ status: 200, contentType: "text/javascript", body: "" }),
  );
}

// Fixture callbacks are named `provide` rather than Playwright's usual `use`: the React hooks
// lint rule reads any `use(...)` call as a hook.
export const test = base.extend<{ newVisitor: () => Promise<BrowserContext> }>({
  extraHTTPHeaders: async ({}, provide, testInfo) => {
    await provide(visitorHeaders(testInfo.workerIndex));
  },
  context: async ({ context }, provide) => {
    await leaveOutVercelToolbar(context);
    await provide(context);
  },
  /** Another browser context, as a second visitor with an address of their own. */
  newVisitor: async ({ browser, baseURL }, provide, testInfo) => {
    const contexts: BrowserContext[] = [];
    await provide(async () => {
      const context = await browser.newContext({ baseURL, extraHTTPHeaders: visitorHeaders(testInfo.workerIndex) });
      await leaveOutVercelToolbar(context);
      contexts.push(context);
      return context;
    });
    for (const context of contexts) await context.close();
  },
});
