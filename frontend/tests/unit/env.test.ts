import { describe, expect, it } from "vitest";
import { deploymentEnv } from "@/lib/env";

describe("deploymentEnv", () => {
  it("reads production and preview from VERCEL_ENV", () => {
    expect(deploymentEnv({ VERCEL_ENV: "production" })).toBe("production");
    expect(deploymentEnv({ VERCEL_ENV: "preview" })).toBe("preview");
  });

  it("treats a missing or unknown VERCEL_ENV as development", () => {
    expect(deploymentEnv({})).toBe("development");
    expect(deploymentEnv({ VERCEL_ENV: "weird" })).toBe("development");
  });
});
