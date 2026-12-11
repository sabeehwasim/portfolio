import { afterEach, expect, test, vi } from "vitest";
import nextConfig from "@/next.config";

afterEach(() => {
  vi.unstubAllEnvs();
});

test("off Vercel, /api/py goes to the local Python service", async () => {
  vi.stubEnv("VERCEL", undefined);
  vi.stubEnv("PY_DEV_URL", undefined);
  expect(await nextConfig.rewrites?.()).toEqual([
    { source: "/api/py/:path*", destination: "http://127.0.0.1:8100/api/py/:path*" },
  ]);
});

test("PY_DEV_URL points it at another address", async () => {
  vi.stubEnv("VERCEL", undefined);
  vi.stubEnv("PY_DEV_URL", "http://127.0.0.1:8200");
  expect(await nextConfig.rewrites?.()).toEqual([
    { source: "/api/py/:path*", destination: "http://127.0.0.1:8200/api/py/:path*" },
  ]);
});

test("on Vercel, the platform routes /api/py itself", async () => {
  vi.stubEnv("VERCEL", "1");
  expect(await nextConfig.rewrites?.()).toEqual([]);
});
