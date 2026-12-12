import { describe, expect, it } from "vitest";
import {
  BOARD_LIMITS,
  type Board,
  type Card,
  type Filters,
  type LabelId,
  NO_FILTERS,
  type PersonId,
  addCard,
  addColumn,
  cardMatches,
  columnOfCard,
  countCards,
  deleteCard,
  deleteColumn,
  dueStatus,
  moveCard,
  moveColumn,
  renameColumn,
  restoreCard,
  restoreColumn,
  seedBoard,
  updateCard,
  visibleCardIds,
} from "@/features/tasks/board";

const TODAY = "2026-12-12";

function counter(prefix = "id") {
  let n = 0;
  return () => `${prefix}-${++n}`;
}

const seed = () => seedBoard(TODAY, counter());
const column = (board: Board, title: string) => board.columns.find((c) => c.title === title)!;
const titles = (board: Board, columnTitle: string) =>
  column(board, columnTitle).cardIds.map((id) => board.cards[id].title);
const cardId = (board: Board, title: string) => Object.values(board.cards).find((c) => c.title === title)!.id;

const REORDER = "Reorder kraft mailers from Northbeam";
const PHOTOGRAPH = "Photograph the spring notebooks";
const FERNHILL = "Answer Fernhill Books' wholesale enquiry";
const SIZE_CHART = "Fix the size chart link";

describe("the board", () => {
  it("the sample board has four columns and twelve cards dated from today", () => {
    const board = seed();
    expect(board.version).toBe(1);
    expect(board.columns.map((c) => c.title)).toEqual(["Ideas", "To do", "Doing", "Done"]);
    expect(board.columns.map((c) => c.cardIds.length)).toEqual([3, 4, 2, 3]);
    expect(countCards(board)).toBe(12);
    expect(titles(board, "To do")).toEqual([REORDER, PHOTOGRAPH, FERNHILL, SIZE_CHART]);
    const due = (title: string) => board.cards[cardId(board, title)].due;
    expect(due(FERNHILL)).toBe("2026-12-11");
    expect(due(SIZE_CHART)).toBe("2026-12-12");
    expect(due(REORDER)).toBe("2026-12-14");
    const ids = [...board.columns.map((c) => c.id), ...Object.keys(board.cards)];
    expect(new Set(ids).size).toBe(ids.length);
    for (const [id, card] of Object.entries(board.cards)) expect(card.id).toBe(id);
  });

  it("dates the sample board across a month and a year", () => {
    const board = seedBoard("2026-12-31", counter());
    expect(board.cards[cardId(board, REORDER)].due).toBe("2027-01-02");
    expect(board.cards[cardId(board, FERNHILL)].due).toBe("2026-12-30");
  });

  it("moves a card within a column, before another card", () => {
    const board = seed();
    const moved = moveCard(board, cardId(board, SIZE_CHART), column(board, "To do").id, cardId(board, REORDER));
    expect(titles(moved, "To do")).toEqual([SIZE_CHART, REORDER, PHOTOGRAPH, FERNHILL]);
    expect(titles(board, "To do")).toEqual([REORDER, PHOTOGRAPH, FERNHILL, SIZE_CHART]);
  });

  it("moves a card to another column, at the end when no card follows", () => {
    const board = seed();
    const moved = moveCard(board, cardId(board, SIZE_CHART), column(board, "Doing").id, null);
    expect(titles(moved, "Doing")).toEqual([
      "Write descriptions for the A5 planners",
      "Count stock before the holiday rush",
      SIZE_CHART,
    ]);
    expect(titles(moved, "To do")).toEqual([REORDER, PHOTOGRAPH, FERNHILL]);
    expect(columnOfCard(moved, cardId(board, SIZE_CHART))?.title).toBe("Doing");
  });

  it("moving among visible cards places the card before the card it was dropped on", () => {
    const board = seed();
    const week: Filters = { ...NO_FILTERS, due: "week" };
    const todo = column(board, "To do");
    // Fernhill's enquiry is overdue, so the filter hides it between the photographs and the size chart.
    expect(visibleCardIds(todo, board, week, TODAY).map((id) => board.cards[id].title)).toEqual([
      REORDER,
      PHOTOGRAPH,
      SIZE_CHART,
    ]);
    const moved = moveCard(board, cardId(board, SIZE_CHART), todo.id, cardId(board, PHOTOGRAPH));
    expect(titles(moved, "To do")).toEqual([REORDER, SIZE_CHART, PHOTOGRAPH, FERNHILL]);
  });

  it("ignores moves with unknown ids, and onto itself", () => {
    const board = seed();
    const sizeChart = cardId(board, SIZE_CHART);
    const todo = column(board, "To do").id;
    expect(moveCard(board, "nope", todo, null)).toBe(board);
    expect(moveCard(board, sizeChart, "nope", null)).toBe(board);
    expect(moveCard(board, sizeChart, todo, "nope")).toBe(board);
    expect(moveCard(board, sizeChart, todo, cardId(board, "Gift wrapping at checkout"))).toBe(board);
    expect(moveCard(board, sizeChart, todo, sizeChart)).toBe(board);
    expect(moveCard(board, sizeChart, todo, null)).toBe(board);
    expect(moveCard(board, cardId(board, FERNHILL), todo, sizeChart)).toBe(board);
  });

  it("moves a column to a new index", () => {
    const board = seed();
    expect(moveColumn(board, column(board, "Done").id, 0).columns.map((c) => c.title)).toEqual([
      "Done",
      "Ideas",
      "To do",
      "Doing",
    ]);
    expect(moveColumn(board, column(board, "Ideas").id, 9).columns.map((c) => c.title)).toEqual([
      "To do",
      "Doing",
      "Done",
      "Ideas",
    ]);
    expect(moveColumn(board, column(board, "Ideas").id, 0)).toBe(board);
    expect(moveColumn(board, "nope", 0)).toBe(board);
  });

  it("adds a card at the foot of a column, trimmed, and ignores an empty title", () => {
    const board = seed();
    const ideas = column(board, "Ideas").id;
    const added = addCard(board, ideas, "  Gift cards  ", () => "new-card");
    expect(titles(added, "Ideas").at(-1)).toBe("Gift cards");
    expect(added.cards["new-card"]).toEqual({
      id: "new-card",
      title: "Gift cards",
      notes: "",
      label: null,
      person: null,
      due: null,
    });
    expect(addCard(board, ideas, "   ", () => "x")).toBe(board);
    expect(addCard(board, ideas, "x".repeat(BOARD_LIMITS.title + 1), () => "x")).toBe(board);
    expect(addCard(board, "nope", "Gift cards", () => "x")).toBe(board);
  });

  it("adds a column at the end, within 1 to 40 characters", () => {
    const board = seed();
    const added = addColumn(board, "  Waiting  ", () => "new-column");
    expect(added.columns.at(-1)).toEqual({ id: "new-column", title: "Waiting", cardIds: [] });
    expect(addColumn(board, " ", () => "x")).toBe(board);
    expect(addColumn(board, "x".repeat(BOARD_LIMITS.columnTitle + 1), () => "x")).toBe(board);
  });

  it("won't add past the limits", () => {
    const more = counter("more");
    let full = seed();
    const ideas = column(full, "Ideas").id;
    for (let i = 0; i < BOARD_LIMITS.cards && countCards(full) < BOARD_LIMITS.cards; i += 1) {
      full = addCard(full, ideas, "Another idea", more);
    }
    expect(countCards(full)).toBe(300);
    expect(addCard(full, ideas, "One too many", more)).toBe(full);

    let wide = seed();
    for (let i = 0; i < BOARD_LIMITS.columns && wide.columns.length < BOARD_LIMITS.columns; i += 1) {
      wide = addColumn(wide, "Later", more);
    }
    expect(wide.columns).toHaveLength(10);
    expect(addColumn(wide, "One too many", more)).toBe(wide);
  });

  it("edits a card and moves it to the end of another column", () => {
    const board = seed();
    const sizeChart = cardId(board, SIZE_CHART);
    const edited = updateCard(
      board,
      sizeChart,
      { title: "  Fix the size chart links  ", notes: "Both notebook pages.", label: "shop", person: "leo", due: "2026-12-20" },
      column(board, "Doing").id,
    );
    expect(edited.cards[sizeChart]).toEqual({
      id: sizeChart,
      title: "Fix the size chart links",
      notes: "Both notebook pages.",
      label: "shop",
      person: "leo",
      due: "2026-12-20",
    });
    expect(titles(edited, "Doing").at(-1)).toBe("Fix the size chart links");
    expect(titles(edited, "To do")).toEqual([REORDER, PHOTOGRAPH, FERNHILL]);

    expect(updateCard(board, sizeChart, { title: SIZE_CHART })).toBe(board);
    expect(updateCard(board, sizeChart, {}, column(board, "To do").id)).toBe(board);
    expect(updateCard(board, sizeChart, { title: "   " })).toBe(board);
    expect(updateCard(board, sizeChart, { notes: "x".repeat(BOARD_LIMITS.notes + 1) })).toBe(board);
    expect(updateCard(board, sizeChart, { label: "shop" }, "nope")).toBe(board);
    expect(updateCard(board, "nope", { title: "Anything" })).toBe(board);
  });

  it("an edit a saved board couldn't hold changes nothing", () => {
    const board = seed();
    const sizeChart = cardId(board, SIZE_CHART);
    // A date field lets the year run past four digits; a saved board keeps only real YYYY-MM-DD days.
    for (const due of ["20266-12-12", "2026-02-30", "2026-1-5", "", "tomorrow"]) {
      expect(updateCard(board, sizeChart, { title: "Kept?", due })).toBe(board);
    }
    expect(updateCard(board, sizeChart, { label: "toString" as LabelId })).toBe(board);
    expect(updateCard(board, sizeChart, { person: "__proto__" as PersonId })).toBe(board);
    expect(updateCard(board, sizeChart, { due: "9999-12-31" }).cards[sizeChart].due).toBe("9999-12-31");
    expect(updateCard(board, sizeChart, { due: "0202-12-12" }).cards[sizeChart].due).toBe("0202-12-12");
  });

  it("puts a deleted card back at its place in its column, whatever changed since", () => {
    const board = seed();
    const todo = column(board, "To do").id;
    const fernhill = cardId(board, FERNHILL);
    const card = board.cards[fernhill];
    const later = updateCard(deleteCard(board, fernhill), cardId(board, REORDER), { title: "Reorder mailers" });
    const back = restoreCard(later, card, todo, 2);
    expect(titles(back, "To do")).toEqual(["Reorder mailers", PHOTOGRAPH, FERNHILL, SIZE_CHART]);
    expect(back.cards[fernhill]).toEqual(card);
    // A column that's shorter now takes it at its foot.
    const shorter = deleteCard(deleteCard(later, cardId(later, PHOTOGRAPH)), cardId(later, SIZE_CHART));
    expect(titles(restoreCard(shorter, card, todo, 2), "To do")).toEqual(["Reorder mailers", FERNHILL]);
    // Its column gone, the card already back, or no room for it: nothing changes.
    expect(restoreCard(later, card, "missing", 2)).toBe(later);
    expect(restoreCard(back, card, todo, 2)).toBe(back);
    const more = counter("more");
    let full = later;
    while (countCards(full) < BOARD_LIMITS.cards) full = addCard(full, todo, "Filler", more);
    expect(restoreCard(full, card, todo, 2)).toBe(full);
  });

  it("puts a deleted column back at its place with its cards, whatever changed since", () => {
    const board = seed();
    const doing = column(board, "Doing");
    const cards = doing.cardIds.map((id) => board.cards[id]);
    const later = renameColumn(deleteColumn(board, doing.id), column(board, "Ideas").id, "Someday");
    const back = restoreColumn(later, doing, cards, 2);
    expect(back.columns.map((c) => c.title)).toEqual(["Someday", "To do", "Doing", "Done"]);
    expect(titles(back, "Doing")).toEqual(titles(board, "Doing"));
    expect(countCards(back)).toBe(12);
    // Fewer columns now: it goes last.
    const fewer = deleteColumn(deleteColumn(later, column(later, "To do").id), column(later, "Done").id);
    expect(restoreColumn(fewer, doing, cards, 2).columns.map((c) => c.title)).toEqual(["Someday", "Doing"]);
    // Already back, no room for another column, or no room for all its cards: nothing changes.
    expect(restoreColumn(back, doing, cards, 2)).toBe(back);
    const more = counter("more");
    let crowded = later;
    while (crowded.columns.length < BOARD_LIMITS.columns) crowded = addColumn(crowded, "More", more);
    expect(restoreColumn(crowded, doing, cards, 2)).toBe(crowded);
    let nearlyFull = later;
    while (countCards(nearlyFull) < BOARD_LIMITS.cards - cards.length + 1) {
      nearlyFull = addCard(nearlyFull, column(later, "Done").id, "Filler", more);
    }
    expect(restoreColumn(nearlyFull, doing, cards, 2)).toBe(nearlyFull);
  });

  it("deletes a card, and a column with its cards", () => {
    const board = seed();
    const sizeChart = cardId(board, SIZE_CHART);
    const withoutCard = deleteCard(board, sizeChart);
    expect(withoutCard.cards[sizeChart]).toBeUndefined();
    expect(titles(withoutCard, "To do")).toEqual([REORDER, PHOTOGRAPH, FERNHILL]);
    expect(deleteCard(board, "nope")).toBe(board);

    const withoutColumn = deleteColumn(board, column(board, "To do").id);
    expect(withoutColumn.columns.map((c) => c.title)).toEqual(["Ideas", "Doing", "Done"]);
    expect(countCards(withoutColumn)).toBe(8);
    expect(withoutColumn.cards[sizeChart]).toBeUndefined();
    expect(deleteColumn(board, "nope")).toBe(board);
  });

  it("renames a column within 1 to 40 characters", () => {
    const board = seed();
    const ideas = column(board, "Ideas").id;
    expect(renameColumn(board, ideas, "  Someday  ").columns[0].title).toBe("Someday");
    expect(renameColumn(board, ideas, "   ")).toBe(board);
    expect(renameColumn(board, ideas, "x".repeat(BOARD_LIMITS.columnTitle + 1))).toBe(board);
    expect(renameColumn(board, ideas, "Ideas")).toBe(board);
    expect(renameColumn(board, "nope", "Someday")).toBe(board);
  });

  it("filters by text in titles and notes, case-insensitive, by label, by person and by due date", () => {
    const board = seed();
    const shown = (filters: Partial<Filters>) =>
      Object.values(board.cards)
        .filter((card) => cardMatches(card, { ...NO_FILTERS, ...filters }, TODAY))
        .map((card) => card.title)
        .sort();
    expect(shown({})).toHaveLength(12);
    expect(shown({ text: "  SIZE CHART " })).toEqual([SIZE_CHART]);
    expect(shown({ text: "price list" })).toEqual([FERNHILL]);
    expect(shown({ label: "wholesale" })).toEqual([FERNHILL, "Send samples to Corner Stationers"]);
    expect(shown({ person: "jonah" })).toEqual(["Count stock before the holiday rush", REORDER]);
    expect(shown({ due: "overdue" })).toEqual([FERNHILL]);
    expect(shown({ due: "week" })).toEqual(["Count stock before the holiday rush", SIZE_CHART, PHOTOGRAPH, REORDER]);
    expect(shown({ label: "website", person: "priya", due: "week" })).toEqual([SIZE_CHART]);

    const card = (due: string | null): Card => ({ id: "x", title: "x", notes: "", label: null, person: null, due });
    expect(cardMatches(card("2026-12-19"), { ...NO_FILTERS, due: "week" }, TODAY)).toBe(true);
    expect(cardMatches(card("2026-12-20"), { ...NO_FILTERS, due: "week" }, TODAY)).toBe(false);
    expect(cardMatches(card(null), { ...NO_FILTERS, due: "overdue" }, TODAY)).toBe(false);
    expect(cardMatches(card(null), { ...NO_FILTERS, due: "week" }, TODAY)).toBe(false);
  });

  it("says when a card is due: overdue, today, within a week or later", () => {
    expect(dueStatus("2026-12-11", TODAY)).toBe("overdue");
    expect(dueStatus("2026-12-12", TODAY)).toBe("today");
    expect(dueStatus("2026-12-19", TODAY)).toBe("soon");
    expect(dueStatus("2026-12-20", TODAY)).toBe("later");
    expect(dueStatus(null, TODAY)).toBeNull();
    expect(dueStatus("2027-01-02", "2026-12-31")).toBe("soon");
  });
});
