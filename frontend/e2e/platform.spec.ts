import { expect, test } from "./fixtures";

// The local server runs with DATABASE_URL=memory:// (see playwright.config.ts). Hitting the
// nightly job proves that database is up inside `next start`, the way the demo will use it.
test("the nightly job runs against the in-memory database", async ({ request }) => {
  test.skip(!!process.env.BASE_URL, "local in-memory database only");
  const res = await request.get("/api/cron/nightly", { headers: { authorization: "Bearer e2e-cron-secret" } });
  expect(res.status()).toBe(200);
  expect((await res.json()).ok).toBe(true);
});

// /api/py/* belongs to the Python service: on Vercel through vercel.json, locally through next.config.ts's
// rewrite to the uvicorn server that playwright.config.ts starts beside the site.
test("the Python service answers through the site", async ({ request }) => {
  const res = await request.get("/api/py/health");
  expect(res.status()).toBe(200);
  expect(await res.json()).toEqual({ status: "ok" });
});
