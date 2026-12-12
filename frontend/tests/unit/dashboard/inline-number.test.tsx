import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { FeedbackProvider, FeedbackRegion } from "@/features/dashboard/components/Feedback";
import { InlineNumber } from "@/features/dashboard/components/InlineNumber";
import type { ActionResult } from "@/features/dashboard/copies";
import { BUSY_MESSAGE, EXPIRED_TITLE } from "@/features/dashboard/copy";

const EDIT = "Edit stock for Gel Pen 0.5, Black";
const FIELD = "Stock for Gel Pen 0.5, Black";

function showNumber(result: ActionResult = { status: "ok", message: "Stock for Gel Pen 0.5, Black set to 40" }) {
  const action = vi.fn<(previous: ActionResult | null, form: FormData) => Promise<ActionResult>>(async () => result);
  render(
    <FeedbackProvider>
      <InlineNumber productId={15} field="stock" value={12} name="Gel Pen 0.5" variant="Black" action={action} />
      <FeedbackRegion />
    </FeedbackProvider>,
  );
  return { action, edit: screen.getByRole("button", { name: EDIT }) };
}

describe("a number edited in place", () => {
  it("shows the number with a button to edit it, and Escape leaves it as it was", async () => {
    const user = userEvent.setup();
    const { action, edit } = showNumber();
    expect(screen.getByText("12")).toBeInTheDocument();

    await user.click(edit);
    const field = screen.getByRole("spinbutton", { name: FIELD });
    expect(field).toHaveFocus();
    expect(field).toHaveValue(12);
    await user.clear(field);
    await user.type(field, "99");
    await user.keyboard("{Escape}");

    expect(screen.queryByRole("spinbutton")).not.toBeInTheDocument();
    expect(screen.getByText("12")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: EDIT })).toHaveFocus();
    expect(action).not.toHaveBeenCalled();
  });

  it("saves with Enter, sending the product, the field and the number, and says what changed", async () => {
    const user = userEvent.setup();
    const { action, edit } = showNumber();

    await user.click(edit);
    const field = screen.getByRole("spinbutton", { name: FIELD });
    await user.clear(field);
    await user.type(field, "40{Enter}");

    expect(await screen.findByText("Stock for Gel Pen 0.5, Black set to 40")).toBeInTheDocument();
    expect(action).toHaveBeenCalledTimes(1);
    expect(Object.fromEntries(action.mock.calls[0][1])).toEqual({ productId: "15", field: "stock", value: "40" });
    // The message is announced first; the field closes in the transition after it.
    await waitFor(() => expect(screen.queryByRole("spinbutton")).not.toBeInTheDocument());
    expect(screen.getByRole("button", { name: EDIT })).toHaveFocus();
  });

  it.each([
    { result: { status: "busy" } as const, shown: BUSY_MESSAGE },
    { result: { status: "expired" } as const, shown: EXPIRED_TITLE },
    { result: { status: "invalid", message: "That product isn't in your demo copy." } as const, shown: "That product isn't in your demo copy." },
  ])("a refused inline edit keeps the typed number ($result.status)", async ({ result, shown }) => {
    const user = userEvent.setup();
    const { action, edit } = showNumber(result);

    await user.click(edit);
    const field = screen.getByRole("spinbutton", { name: FIELD });
    await user.clear(field);
    await user.type(field, "40{Enter}");

    expect(await screen.findByText(shown)).toBeInTheDocument();
    expect(action).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.getByRole("button", { name: "Set" })).toBeEnabled());
    expect(screen.getByRole("spinbutton", { name: FIELD })).toHaveValue(40);
  });

  it("stays open with the number typed when the change is refused", async () => {
    const user = userEvent.setup();
    const { edit } = showNumber({ status: "invalid", message: "That product isn't in your demo copy." });

    await user.click(edit);
    await user.click(screen.getByRole("button", { name: "Set" }));

    expect(await screen.findByText("That product isn't in your demo copy.")).toBeInTheDocument();
    expect(screen.getByRole("spinbutton", { name: FIELD })).toHaveValue(12);
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.getByRole("button", { name: EDIT })).toHaveFocus();
  });
});
