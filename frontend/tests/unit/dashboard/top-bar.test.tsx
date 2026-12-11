import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ToPackBadge } from "@/features/dashboard/components/ToPackBadge";
import { TopBar } from "@/features/dashboard/components/TopBar";
import { getDemoContext } from "@/features/dashboard/demo-session";
import { countToPack } from "@/features/dashboard/queries/today";

vi.mock("@/features/dashboard/demo-session", () => ({ getDemoContext: vi.fn() }));
vi.mock("@/features/dashboard/queries/today", () => ({ countToPack: vi.fn() }));

const failure = new Error("connect ECONNREFUSED");

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.clearAllMocks();
  vi.restoreAllMocks();
});

// The page under the bar shows the error page; the bar itself must not take the whole demo down with it.
describe("when the database can't be reached", () => {
  it("the top bar keeps its logo and leaves out the tabs", async () => {
    vi.mocked(getDemoContext).mockRejectedValue(failure);
    render(await TopBar());
    expect(screen.getByRole("link", { name: "Dotwell" })).toBeVisible();
    expect(screen.queryByRole("navigation")).toBeNull();
    expect(console.error).toHaveBeenCalled();
  });

  it("the Orders badge is left out", async () => {
    vi.mocked(getDemoContext).mockResolvedValue({
      session: { state: "live", sandboxId: "0193b0c4-7d2e-7a1f-8b3c-2d4e5f607182" },
      db: {} as never,
      now: new Date("2026-12-11T15:00:00Z"),
    });
    vi.mocked(countToPack).mockRejectedValue(failure);
    expect(await ToPackBadge()).toBeNull();
  });
});
