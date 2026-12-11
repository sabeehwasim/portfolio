import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { ActionResult } from "@/features/dashboard/copies";
import { BUSY_MESSAGE } from "@/features/dashboard/copy";
import { FeedbackProvider, FeedbackRegion } from "@/features/dashboard/components/Feedback";
import { SelectAllBox, SelectBox, SelectionBar, SelectionProvider } from "@/features/dashboard/components/Selection";

function showPage(answer: ActionResult = { status: "ok", message: "2 orders marked shipped" }) {
  const action = vi.fn<(previous: ActionResult | null, form: FormData) => Promise<ActionResult>>(async () => answer);
  render(
    <FeedbackProvider>
      <SelectionProvider ids={[4, 9, 12]}>
        <SelectionBar action={action} />
        <SelectAllBox />
        <SelectBox id={4} number={10004} />
        <SelectBox id={9} number={10009} />
        <SelectBox id={12} number={10012} />
      </SelectionProvider>
      <FeedbackRegion />
    </FeedbackProvider>,
  );
  const box = (number: number) => screen.getByRole("checkbox", { name: `Select order #${number}` });
  return { action, box, all: screen.getByRole("checkbox", { name: "Select all orders on this page" }) };
}

describe("selecting orders on a page", () => {
  it("ticks the whole page from the header box, which is half-ticked while only some are", async () => {
    const user = userEvent.setup();
    const { box, all } = showPage();
    expect(screen.queryByRole("button", { name: "Mark packed" })).not.toBeInTheDocument();

    await user.click(box(10009));
    expect(all).toBePartiallyChecked();
    expect(screen.getByText("1 selected")).toBeInTheDocument();

    await user.click(all);
    for (const input of [box(10004), box(10009), box(10012), all]) expect(input).toBeChecked();
    expect(screen.getByText("3 selected")).toBeInTheDocument();

    await user.click(all);
    for (const input of [box(10004), box(10009), box(10012)]) expect(input).not.toBeChecked();
    expect(screen.queryByRole("button", { name: "Mark shipped" })).not.toBeInTheDocument();
  });

  it("marks the ticked orders shipped, then clears the selection", async () => {
    const user = userEvent.setup();
    const { action, box } = showPage();
    await user.click(box(10004));
    await user.click(box(10012));
    await user.click(screen.getByRole("button", { name: "Mark shipped" }));

    expect(action).toHaveBeenCalledTimes(1);
    const form = action.mock.calls[0][1];
    expect(form.getAll("orderId")).toEqual(["4", "12"]);
    expect(form.get("status")).toBe("shipped");
    expect(await screen.findByText("2 orders marked shipped")).toBeInTheDocument();
    expect(box(10004)).not.toBeChecked();
    expect(box(10012)).not.toBeChecked();
  });

  it("keeps the selection when the change is refused", async () => {
    const user = userEvent.setup();
    const { box } = showPage({ status: "busy" });
    await user.click(box(10009));
    await user.click(screen.getByRole("button", { name: "Mark packed" }));

    expect(await screen.findByText(BUSY_MESSAGE)).toBeInTheDocument();
    expect(box(10009)).toBeChecked();
  });
});
