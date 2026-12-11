import { expect, test } from "./fixtures";

// The local server runs with DATABASE_URL=memory:// (see playwright.config.ts). Hitting the
// nightly job proves that database is up inside `next start`, the way the demo will use it.
test("the nightly job runs against the in-memory database", async ({ request }) => {
  test.skip(!!process.env.BASE_URL, "local in-memory database only");
  const res = await request.get("/api/cron/nightly", { headers: { authorization: "Bearer e2e-cron-secret" } });
  expect(res.status()).toBe(200);
  expect((await res.json()).ok).toBe(true);
});
