import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { FeedbackProvider, FeedbackRegion } from "@/features/dashboard/components/Feedback";
import { StatusMenu } from "@/features/dashboard/components/StatusMenu";
import type { ActionResult } from "@/features/dashboard/copies";

function showMenu() {
  const action = vi.fn<(previous: ActionResult | null, form: FormData) => Promise<ActionResult>>(async () => ({
    status: "ok",
    message: "Order #10005 marked shipped",
  }));
  render(
    <FeedbackProvider>
      <StatusMenu orderId={5} number={10005} status="packed" action={action} />
      <button type="button">Elsewhere</button>
      <FeedbackRegion />
    </FeedbackProvider>,
  );
  return { action, trigger: screen.getByRole("button", { name: "Packed, status of order #10005" }) };
}

describe("the status menu", () => {
  it("opens from the keyboard, offers every status and closes with Escape", async () => {
    const user = userEvent.setup();
    const { trigger } = showMenu();
    expect(trigger).toHaveAttribute("aria-haspopup", "menu");
    expect(trigger).toHaveAttribute("aria-expanded", "false");

    trigger.focus();
    await user.keyboard("{Enter}");
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    expect(screen.getAllByRole("menuitemradio").map((item) => item.textContent)).toEqual([
      "To pack",
      "Packed",
      "Shipped",
      "Delivered",
      "Refunded",
    ]);
    expect(screen.getByRole("menuitemradio", { name: "Packed" })).toHaveAttribute("aria-checked", "true");
    expect(screen.getByRole("menuitemradio", { name: "Shipped" })).toHaveAttribute("aria-checked", "false");
    expect(screen.getByRole("menuitemradio", { name: "Packed" })).toHaveFocus();

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it("moves with the arrow keys, wraps around, and picks with Enter", async () => {
    const user = userEvent.setup();
    const { action, trigger } = showMenu();

    trigger.focus();
    await user.keyboard("{ArrowDown}");
    expect(screen.getByRole("menuitemradio", { name: "Packed" })).toHaveFocus();
    await user.keyboard("{ArrowUp}{ArrowUp}");
    expect(screen.getByRole("menuitemradio", { name: "Refunded" })).toHaveFocus();
    await user.keyboard("{ArrowDown}{ArrowDown}{ArrowDown}{Enter}");

    expect(action).toHaveBeenCalledTimes(1);
    expect(Object.fromEntries(action.mock.calls[0][1])).toEqual({ orderId: "5", status: "shipped" });
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    expect(await screen.findByText("Order #10005 marked shipped")).toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it("does nothing when the current status is picked, and closes on a click elsewhere", async () => {
    const user = userEvent.setup();
    const { action, trigger } = showMenu();

    await user.click(trigger);
    await user.keyboard(" ");
    expect(action).not.toHaveBeenCalled();
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();

    await user.click(trigger);
    expect(screen.getByRole("menu")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Elsewhere" }));
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });
});
