import { describe, expect, it } from "vitest";
import { deploymentEnv } from "@/lib/env";

describe("deploymentEnv", () => {
  it("reads production and preview from VERCEL_ENV", () => {
    expect(deploymentEnv({ VERCEL_ENV: "production" })).toBe("production");
    expect(deploymentEnv({ VERCEL_ENV: "preview" })).toBe("preview");
  });

  it("shows hidden projects in local development", () => {
    expect(deploymentEnv({ NODE_ENV: "development" })).toBe("development");
    expect(deploymentEnv({ VERCEL_ENV: "development" })).toBe("development");
  });

  it("shows hidden projects in a local production build only when asked to", () => {
    expect(deploymentEnv({ NODE_ENV: "production", SHOW_HIDDEN_PROJECTS: "1" })).toBe("development");
  });

  it("treats anything else as production, so unfinished projects stay hidden", () => {
    expect(deploymentEnv({})).toBe("production");
    expect(deploymentEnv({ NODE_ENV: "production" })).toBe("production");
    expect(deploymentEnv({ VERCEL_ENV: "weird" })).toBe("production");
  });

  it("never shows hidden projects on Vercel production, whatever else is set", () => {
    expect(
      deploymentEnv({ VERCEL_ENV: "production", NODE_ENV: "development", SHOW_HIDDEN_PROJECTS: "1" }),
    ).toBe("production");
  });
});
