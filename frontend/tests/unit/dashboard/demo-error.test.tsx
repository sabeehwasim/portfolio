import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import DemoError from "@/app/(demo)/dashboard/demo/error";
import { BUSY_MESSAGE } from "@/features/dashboard/copy";

describe("the demo's error page", () => {
  it("says the demo is busy and offers to try again", async () => {
    const retry = vi.fn();
    render(<DemoError error={new Error("connect ECONNREFUSED")} retry={retry} reset={vi.fn()} />);

    expect(screen.getByRole("heading", { level: 1, name: "This page didn't load" })).toBeVisible();
    expect(screen.getByText(BUSY_MESSAGE)).toBeVisible();
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(retry).toHaveBeenCalledOnce();
  });

  it("never shows the error's own message", () => {
    render(<DemoError error={new Error("connect ECONNREFUSED 10.0.0.1")} retry={vi.fn()} reset={vi.fn()} />);
    expect(screen.queryByText(/ECONNREFUSED/)).toBeNull();
  });
});
