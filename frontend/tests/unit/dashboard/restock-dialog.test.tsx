import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { FeedbackProvider, FeedbackRegion } from "@/features/dashboard/components/Feedback";
import { RestockDialog } from "@/features/dashboard/components/RestockDialog";

const { restockAction } = vi.hoisted(() => ({ restockAction: vi.fn() }));

vi.mock("@/features/dashboard/actions", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/features/dashboard/actions")>()),
  restockAction,
}));

beforeAll(() => {
  // jsdom has no modal dialogs; opening one only has to show it here.
  HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
    this.open = false;
  };
});

describe("the restock form", () => {
  it("a refused restock keeps the typed number", async () => {
    const message = "Enter at most 10 units: stock can't go past 100,000.";
    restockAction.mockResolvedValue({ status: "invalid", message });
    const user = userEvent.setup();
    render(
      <FeedbackProvider>
        <RestockDialog product={{ id: 4, name: "Gel Pen 0.5", variant: "Black", stock: 99_990, reorderPoint: 10 }} />
        <FeedbackRegion />
      </FeedbackProvider>,
    );

    await user.click(screen.getByRole("button", { name: "Restock Gel Pen 0.5, Black" }));
    const units = screen.getByRole("spinbutton", { name: "Units to add" });
    await user.clear(units);
    await user.type(units, "20{Enter}");

    expect(await screen.findByRole("alert")).toHaveTextContent(message);
    await waitFor(() => expect(screen.getByRole("button", { name: "Restock" })).toBeEnabled());
    expect(screen.getByRole("spinbutton", { name: "Units to add" })).toHaveValue(20);
  });
});
