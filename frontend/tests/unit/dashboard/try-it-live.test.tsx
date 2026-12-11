import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { OpenState } from "@/features/dashboard/actions";
import { TryItLive } from "@/features/dashboard/components/TryItLive";
import { BUSY_MESSAGE } from "@/features/dashboard/copy";

describe("TryItLive", () => {
  it("reads Opening… while the copy is made", async () => {
    let finish: (state: OpenState) => void = () => {};
    const action = () =>
      new Promise<OpenState>((resolve) => {
        finish = resolve;
      });
    render(<TryItLive action={action} />);
    await userEvent.click(screen.getByRole("button", { name: "Try it live" }));
    expect(await screen.findByRole("button", { name: "Opening…" })).toBeDisabled();
    finish({ status: "idle" });
    expect(await screen.findByRole("button", { name: "Try it live" })).toBeEnabled();
  });

  it("says the demo is busy instead of failing", async () => {
    render(<TryItLive action={async () => ({ status: "busy" })} />);
    await userEvent.click(screen.getByRole("button", { name: "Try it live" }));
    expect(await screen.findByText(BUSY_MESSAGE)).toBeInTheDocument();
  });
});
