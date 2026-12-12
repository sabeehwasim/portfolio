import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { TaskBoard } from "@/features/tasks/components/TaskBoard";
import { columnRegion, fakeDialogs, stored, titlesIn } from "./helpers";

beforeAll(fakeDialogs);
beforeEach(() => localStorage.clear());

async function openCard(columnName: string, title: string) {
  const user = userEvent.setup();
  render(<TaskBoard />);
  await screen.findByRole("region", { name: columnName });
  await user.click(within(columnRegion(columnName)).getByRole("button", { name: title }));
  return { user, dialog: screen.getByRole("dialog", { name: "Edit card" }) };
}

describe("the card dialog", () => {
  it("edits a card's details", async () => {
    const { user, dialog } = await openCard("Ideas", "A stall at the winter market");
    const title = within(dialog).getByLabelText("Title");
    await user.clear(title);
    await user.type(title, "A stall at the spring market");
    await user.type(within(dialog).getByLabelText("Notes"), "Ask about a corner pitch.");
    await user.selectOptions(within(dialog).getByLabelText("Label"), "Website");
    await user.selectOptions(within(dialog).getByLabelText("Person"), "Priya Nair");
    fireEvent.change(within(dialog).getByLabelText("Due date"), { target: { value: "2027-03-14" } });
    await user.click(within(dialog).getByRole("button", { name: "Save card" }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    const card = Object.values(stored().cards).find((c) => c.title === "A stall at the spring market");
    expect(card).toMatchObject({ notes: "Ask about a corner pitch.", label: "website", person: "priya", due: "2027-03-14" });
    const item = within(columnRegion("Ideas")).getByRole("button", { name: "A stall at the spring market" }).closest("li")!;
    expect(within(item).getByText("Website")).toBeInTheDocument();
    expect(within(item).getByText("Priya Nair")).toBeInTheDocument();
    expect(within(item).getByText(/^Due /)).toBeInTheDocument();
  });

  it("moves a card without dragging, through the Column field", async () => {
    const { user, dialog } = await openCard("To do", "Fix the size chart link");
    await user.selectOptions(within(dialog).getByLabelText("Column"), "Done");
    await user.click(within(dialog).getByRole("button", { name: "Save card" }));
    expect(titlesIn("Done").at(-1)).toBe("Fix the size chart link");
    expect(titlesIn("To do")).not.toContain("Fix the size chart link");
  });

  it("won't save an empty title", async () => {
    const { user, dialog } = await openCard("To do", "Fix the size chart link");
    const title = within(dialog).getByLabelText("Title");
    await user.clear(title);
    await user.click(within(dialog).getByRole("button", { name: "Save card" }));
    expect(within(dialog).getByText("Give the card a title.")).toBeInTheDocument();
    expect(title).toHaveAttribute("aria-invalid", "true");
    expect(title).toHaveFocus();
    expect(screen.getByRole("dialog", { name: "Edit card" })).toBeInTheDocument();
    expect(titlesIn("To do")).toContain("Fix the size chart link");
  });

  it("won't save a due date whose year runs past four digits", async () => {
    const { user, dialog } = await openCard("To do", "Fix the size chart link");
    const due = within(dialog).getByLabelText("Due date");
    expect(due).toHaveAttribute("max", "9999-12-31");
    fireEvent.change(due, { target: { value: "20266-12-12" } });
    await user.click(within(dialog).getByRole("button", { name: "Save card" }));
    expect(within(dialog).getByText("Enter a due date with a four-digit year.")).toBeInTheDocument();
    expect(due).toHaveAttribute("aria-invalid", "true");
    expect(due).toHaveFocus();
    expect(screen.getByRole("dialog", { name: "Edit card" })).toBeInTheDocument();

    fireEvent.change(due, { target: { value: "2026-12-20" } });
    expect(within(dialog).queryByText("Enter a due date with a four-digit year.")).not.toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Save card" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(Object.values(stored().cards).find((c) => c.title === "Fix the size chart link")?.due).toBe("2026-12-20");
  });

  it("the title stops at 120 characters", async () => {
    const { user, dialog } = await openCard("To do", "Fix the size chart link");
    const title = within(dialog).getByLabelText("Title");
    expect(title).toHaveAttribute("maxLength", "120");
    expect(within(dialog).getByText("97 characters left")).toBeInTheDocument();
    await user.type(title, "s");
    expect(within(dialog).getByText("96 characters left")).toBeInTheDocument();
  });
});
