import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { BOARD_LIMITS, addCard, countCards, deleteCard, seedBoard } from "@/features/tasks/board";
import { TaskBoard } from "@/features/tasks/components/TaskBoard";
import { STORAGE_KEY } from "@/features/tasks/storage";
import { columnRegion, counter, fakeDialogs, localDate, stored, titlesIn } from "./helpers";

beforeAll(fakeDialogs);
beforeEach(() => localStorage.clear());

const SIZE_CHART = "Fix the size chart link";

async function renderBoard() {
  const user = userEvent.setup();
  render(<TaskBoard />);
  await screen.findByRole("region", { name: "To do" });
  return user;
}

/**
 * The board with its clock held: Undo's eight seconds pass only when a test moves the clock on, so a slow machine
 * can't run them out between a deletion and the click on Undo.
 */
async function renderBoardWithHeldClock() {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  // Testing Library moves fake timers on between steps only when it finds Jest; this lends it Vitest's clock.
  vi.stubGlobal("jest", { advanceTimersByTime: (ms: number) => vi.advanceTimersByTime(ms) });
  const user = userEvent.setup({
    advanceTimers: (ms) => {
      vi.advanceTimersByTime(ms);
    },
  });
  render(<TaskBoard />);
  await screen.findByRole("region", { name: "To do" });
  return user;
}

describe("the team board", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("shows the sample board after loading", async () => {
    await renderBoard();
    expect(screen.getAllByRole("heading", { level: 2 }).map((heading) => heading.textContent)).toEqual([
      "Ideas",
      "To do",
      "Doing",
      "Done",
    ]);
    expect(screen.getAllByRole("listitem")).toHaveLength(12);
    expect(screen.queryByText(/Showing \d+ of \d+ cards/)).not.toBeInTheDocument();
    expect(titlesIn("To do").at(-1)).toBe(SIZE_CHART);
    // The first visit keeps its sample board, so the due dates stay put next time.
    expect(countCards(stored())).toBe(12);
  });

  it("shows a board saved earlier", async () => {
    const board = seedBoard(localDate(), counter());
    localStorage.setItem(STORAGE_KEY, JSON.stringify(addCard(board, board.columns[0].id, "Gift cards", () => "gift")));
    await renderBoard();
    expect(titlesIn("Ideas").at(-1)).toBe("Gift cards");
  });

  it("adds a card with Enter", async () => {
    const user = await renderBoard();
    const todo = columnRegion("To do");
    await user.click(within(todo).getByRole("button", { name: "Add a card" }));
    await user.type(within(todo).getByRole("textbox", { name: "Card title" }), "Order gift tags{Enter}");
    expect(titlesIn("To do").at(-1)).toBe("Order gift tags");
    expect(Object.values(stored().cards).map((card) => card.title)).toContain("Order gift tags");
    // The field stays open, empty, for the next card.
    expect(within(todo).getByRole("textbox", { name: "Card title" })).toHaveValue("");
  });

  it("says when the filters hide a card it has just added", async () => {
    const user = await renderBoard();
    await user.selectOptions(screen.getByLabelText("Person"), "Priya Nair");
    const todo = columnRegion("To do");
    await user.click(within(todo).getByRole("button", { name: "Add a card" }));
    const field = within(todo).getByRole("textbox", { name: "Card title" });
    await user.type(field, "Order gift tags{Enter}");
    expect(within(todo).getByRole("status")).toHaveTextContent("Added. The filters hide it.");
    expect(screen.getByText("Showing 3 of 13 cards")).toBeInTheDocument();
    // Typing the next one clears the note, and a card the filters show gets none.
    await user.type(field, "M");
    expect(within(todo).getByRole("status")).toHaveTextContent("");
    await user.click(screen.getByRole("button", { name: "Clear filters" }));
    await user.type(field, "ore tags{Enter}");
    expect(titlesIn("To do").at(-1)).toBe("More tags");
    expect(within(todo).getByRole("status")).toHaveTextContent("");
  });

  it("filters and says how many cards show", async () => {
    const user = await renderBoard();
    await user.selectOptions(screen.getByLabelText("Person"), "Priya Nair");
    expect(screen.getByText("Showing 3 of 12 cards")).toBeInTheDocument();
    expect(screen.getAllByRole("listitem")).toHaveLength(3);
    await user.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(screen.queryByText(/Showing \d+ of \d+ cards/)).not.toBeInTheDocument();
    expect(screen.getAllByRole("listitem")).toHaveLength(12);
    expect(screen.getByLabelText("Person")).toHaveValue("all");
  });

  it("a deleted card can be brought back", async () => {
    const user = await renderBoardWithHeldClock();
    await user.click(within(columnRegion("To do")).getByRole("button", { name: SIZE_CHART }));
    await user.click(within(screen.getByRole("dialog", { name: "Edit card" })).getByRole("button", { name: "Delete card" }));
    expect(screen.getByText(`Deleted ‘${SIZE_CHART}’.`)).toBeInTheDocument();
    expect(titlesIn("To do")).not.toContain(SIZE_CHART);
    expect(countCards(stored())).toBe(11);
    await user.click(screen.getByRole("button", { name: "Undo" }));
    expect(titlesIn("To do").at(-1)).toBe(SIZE_CHART);
    expect(countCards(stored())).toBe(12);
    expect(screen.queryByText(`Deleted ‘${SIZE_CHART}’.`)).not.toBeInTheDocument();
  });

  it("offers Undo for eight seconds", async () => {
    const user = await renderBoardWithHeldClock();
    await user.click(within(columnRegion("To do")).getByRole("button", { name: SIZE_CHART }));
    await user.click(within(screen.getByRole("dialog", { name: "Edit card" })).getByRole("button", { name: "Delete card" }));
    act(() => vi.advanceTimersByTime(7_999));
    expect(screen.getByRole("button", { name: "Undo" })).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(1));
    expect(screen.queryByRole("button", { name: "Undo" })).not.toBeInTheDocument();
    expect(screen.queryByText(`Deleted ‘${SIZE_CHART}’.`)).not.toBeInTheDocument();
  });

  it("Undo lasts through other changes and brings back only what was deleted", async () => {
    const user = await renderBoardWithHeldClock();
    await user.click(within(columnRegion("To do")).getByRole("button", { name: SIZE_CHART }));
    await user.click(within(screen.getByRole("dialog", { name: "Edit card" })).getByRole("button", { name: "Delete card" }));
    const ideas = columnRegion("Ideas");
    await user.click(within(ideas).getByRole("button", { name: "Add a card" }));
    await user.type(within(ideas).getByRole("textbox", { name: "Card title" }), "Order gift tags{Enter}");
    await user.click(screen.getByRole("button", { name: "Undo" }));
    expect(titlesIn("To do").at(-1)).toBe(SIZE_CHART);
    expect(titlesIn("Ideas").at(-1)).toBe("Order gift tags");
    expect(countCards(stored())).toBe(13);
    expect(screen.queryByRole("button", { name: "Undo" })).not.toBeInTheDocument();
  });

  it("an Undo with no room left on the board says so", async () => {
    let board = seedBoard(localDate(), counter());
    const more = counter("more");
    while (countCards(board) < BOARD_LIMITS.cards) board = addCard(board, board.columns[0].id, "Idea", more);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(board));
    const user = await renderBoardWithHeldClock();
    await user.click(within(columnRegion("To do")).getByRole("button", { name: SIZE_CHART }));
    await user.click(within(screen.getByRole("dialog", { name: "Edit card" })).getByRole("button", { name: "Delete card" }));
    const todo = columnRegion("To do");
    await user.click(within(todo).getByRole("button", { name: "Add a card" }));
    await user.type(within(todo).getByRole("textbox", { name: "Card title" }), "Order gift tags{Enter}");
    await user.click(screen.getByRole("button", { name: "Undo" }));
    expect(screen.getByText(`The board is full, so ‘${SIZE_CHART}’ can't come back.`)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Undo" })).not.toBeInTheDocument();
    expect(countCards(stored())).toBe(BOARD_LIMITS.cards);
    expect(titlesIn("To do")).not.toContain(SIZE_CHART);
  });

  it("moves on to the next day at midnight, and when the visitor comes back to the tab", () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
    try {
      vi.setSystemTime(new Date(2026, 11, 12, 23, 59, 30));
      render(<TaskBoard />);
      const card = (column: string, title: string) =>
        within(columnRegion(column)).getByRole("button", { name: title }).closest("li")!;
      expect(within(card("To do", SIZE_CHART)).getByText("Due today")).toBeInTheDocument();

      act(() => vi.advanceTimersByTime(31_000));
      expect(within(card("To do", SIZE_CHART)).getByText("Overdue · 12 Dec")).toBeInTheDocument();
      expect(within(card("Doing", "Count stock before the holiday rush")).getByText("Due today")).toBeInTheDocument();

      // A sleeping laptop runs no timers: coming back to the tab catches the day up.
      vi.setSystemTime(new Date(2026, 11, 14, 9, 0));
      act(() => {
        document.dispatchEvent(new Event("visibilitychange"));
      });
      expect(within(card("Doing", "Count stock before the holiday rush")).getByText("Overdue · 13 Dec")).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it("follows another tab", async () => {
    await renderBoard();
    const board = stored();
    const id = Object.values(board.cards).find((card) => card.title === SIZE_CHART)!.id;
    act(() => {
      window.dispatchEvent(
        new StorageEvent("storage", { key: STORAGE_KEY, newValue: JSON.stringify(deleteCard(board, id)) }),
      );
    });
    expect(titlesIn("To do")).not.toContain(SIZE_CHART);
    // Another tab's broken write changes nothing here.
    act(() => {
      window.dispatchEvent(new StorageEvent("storage", { key: STORAGE_KEY, newValue: "{" }));
    });
    expect(screen.getAllByRole("listitem")).toHaveLength(11);
  });

  it("says when the saved board couldn't be read", async () => {
    localStorage.setItem(STORAGE_KEY, "{");
    await renderBoard();
    expect(screen.getByText("Your saved board couldn't be read, so the sample board is back.")).toBeInTheDocument();
    expect(screen.getAllByRole("listitem")).toHaveLength(12);
  });

  it("reset asks first", async () => {
    const board = seedBoard(localDate(), counter());
    localStorage.setItem(STORAGE_KEY, JSON.stringify(deleteCard(board, board.columns[1].cardIds[0])));
    const user = await renderBoard();
    expect(screen.getAllByRole("listitem")).toHaveLength(11);
    await user.click(screen.getByRole("button", { name: "Reset board" }));
    const confirm = screen.getByRole("dialog", { name: "Bring back the sample board?" });
    expect(within(confirm).getByText("Your changes will be lost.")).toBeInTheDocument();
    await user.click(within(confirm).getByRole("button", { name: "Reset board" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getAllByRole("listitem")).toHaveLength(12);
    expect(countCards(stored())).toBe(12);
  });

  it("a column with cards asks before it's deleted", async () => {
    const user = await renderBoard();
    await user.click(within(columnRegion("To do")).getByRole("button", { name: "Actions for To do" }));
    await user.click(screen.getByRole("menuitem", { name: "Delete column" }));
    const confirm = screen.getByRole("dialog", { name: "Delete To do and its 4 cards?" });
    await user.click(within(confirm).getByRole("button", { name: "Delete column" }));
    expect(screen.queryByRole("region", { name: "To do" })).not.toBeInTheDocument();
    expect(screen.getByText("Deleted ‘To do’.")).toBeInTheDocument();
    expect(countCards(stored())).toBe(8);

    // An empty column goes at once.
    await user.click(screen.getByRole("button", { name: "Add a column" }));
    await user.type(screen.getByRole("textbox", { name: "Column name" }), "Waiting{Enter}");
    await user.click(within(columnRegion("Waiting")).getByRole("button", { name: "Actions for Waiting" }));
    await user.click(screen.getByRole("menuitem", { name: "Delete column" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Waiting" })).not.toBeInTheDocument();
  });

  it("a column's menu renames it, adds one after the last, and moves it left and right", async () => {
    const user = await renderBoard();
    const headings = () => screen.getAllByRole("heading", { level: 2 }).map((heading) => heading.textContent);

    await user.click(within(columnRegion("Ideas")).getByRole("button", { name: "Actions for Ideas" }));
    await user.click(screen.getByRole("menuitem", { name: "Rename" }));
    const name = within(columnRegion("Ideas")).getByRole("textbox", { name: "Column name" });
    await user.clear(name);
    await user.type(name, "Someday{Enter}");
    expect(headings()).toEqual(["Someday", "To do", "Doing", "Done"]);

    await user.click(screen.getByRole("button", { name: "Add a column" }));
    await user.type(screen.getByRole("textbox", { name: "Column name" }), "Waiting{Enter}");
    expect(headings()).toEqual(["Someday", "To do", "Doing", "Done", "Waiting"]);

    await user.click(within(columnRegion("Someday")).getByRole("button", { name: "Actions for Someday" }));
    expect(screen.getByRole("menuitem", { name: "Move left" })).toHaveAttribute("aria-disabled", "true");
    await user.click(screen.getByRole("menuitem", { name: "Move right" }));
    expect(headings()).toEqual(["To do", "Someday", "Doing", "Done", "Waiting"]);

    await user.click(within(columnRegion("Someday")).getByRole("button", { name: "Actions for Someday" }));
    await user.click(screen.getByRole("menuitem", { name: "Move left" }));
    expect(headings()).toEqual(["Someday", "To do", "Doing", "Done", "Waiting"]);
    expect(stored().columns.map((column) => column.title)).toEqual(["Someday", "To do", "Doing", "Done", "Waiting"]);
  });

  it("won't add a card past the limit", async () => {
    let board = seedBoard(localDate(), counter());
    const more = counter("more");
    for (let i = 0; i < BOARD_LIMITS.cards && countCards(board) < BOARD_LIMITS.cards; i += 1) {
      board = addCard(board, board.columns[0].id, `Idea ${i}`, more);
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(board));
    await renderBoard();
    const buttons = screen.getAllByRole("button", { name: "Add a card" });
    expect(buttons).toHaveLength(4);
    for (const button of buttons) {
      expect(button).toBeDisabled();
      expect(button).toHaveAccessibleDescription("The board holds up to 300 cards.");
    }
  });
});
