import { describe, expect, it } from "vitest";
import {
  type Board,
  type LabelId,
  type PersonId,
  addCard,
  addColumn,
  deleteCard,
  deleteColumn,
  moveCard,
  moveColumn,
  renameColumn,
  restoreCard,
  restoreColumn,
  seedBoard,
  updateCard,
} from "@/features/tasks/board";
import { parseBoard } from "@/features/tasks/storage";

/** A seeded generator (mulberry32), so a failure names the seed and step that find it again. */
function generator(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// What a visitor, a stale screen or a tampered page could ask of the rules: the good with the bad.
const TITLES = ["Ship the order", "  padded  ", "", "   ", "x".repeat(40), "x".repeat(41), "x".repeat(120), "x".repeat(121)];
const NOTES = ["", "Ask first.", "n".repeat(1000), "n".repeat(1001)];
const DUES = [null, "2026-12-20", "9999-12-31", "0202-12-12", "20266-12-12", "2026-02-30", "2026-1-5", "", "tomorrow"];
const LABEL_IDS = [null, "shop", "marketing", "toString", "nope"] as (LabelId | null)[];
const PERSON_IDS = [null, "maya", "leo", "__proto__", "nobody"] as (PersonId | null)[];
const INDEXES = [-1, 0, 1, 3, 9, 99];
const STRANGERS = ["missing", "toString", "__proto__"];

describe("the board rules", () => {
  it.each([1, 2, 3, 4, 5, 6, 7, 8])("only make boards that come back from storage as they were (seed %i)", (seed) => {
    const random = generator(seed);
    const pick = <T,>(items: readonly T[]): T => items[Math.floor(random() * items.length)];
    const maybe = <T,>(items: readonly T[]): T | undefined => (random() < 0.5 ? pick(items) : undefined);
    let made = 0;
    const newId = () => `made-${seed}-${++made}`;
    const columnIds = (board: Board) => [...board.columns.map((column) => column.id), ...STRANGERS];
    const cardIds = (board: Board) => [...Object.keys(board.cards), ...STRANGERS];
    const changes = () => {
      const all = { title: maybe(TITLES), notes: maybe(NOTES), label: maybe(LABEL_IDS), person: maybe(PERSON_IDS), due: maybe(DUES) };
      return Object.fromEntries(Object.entries(all).filter(([, value]) => value !== undefined));
    };
    // What this run deleted, with where it was, for the restore steps to put back later, among other changes.
    const trash: ((board: Board) => Board)[] = [];
    function throwAwayCard(board: Board, id: string) {
      const from = board.columns.find((column) => column.cardIds.includes(id));
      if (from) {
        const card = board.cards[id];
        const index = from.cardIds.indexOf(id);
        trash.push((b) => restoreCard(b, card, pick([from.id, ...columnIds(b)]), pick([index, ...INDEXES])));
      }
      return deleteCard(board, id);
    }
    function throwAwayColumn(board: Board, id: string) {
      const index = board.columns.findIndex((column) => column.id === id);
      if (index >= 0) {
        const column = board.columns[index];
        const cards = column.cardIds.map((cardId) => board.cards[cardId]);
        trash.push((b) => restoreColumn(b, column, cards, pick([index, ...INDEXES])));
      }
      return deleteColumn(board, id);
    }

    const steps: [string, (board: Board) => Board][] = [
      ["addCard", (b) => addCard(b, pick(columnIds(b)), pick(TITLES), newId)],
      ["addCard", (b) => addCard(b, pick(columnIds(b)), pick(TITLES), newId)],
      ["addColumn", (b) => addColumn(b, pick(TITLES), newId)],
      ["renameColumn", (b) => renameColumn(b, pick(columnIds(b)), pick(TITLES))],
      ["deleteColumn", (b) => throwAwayColumn(b, pick(columnIds(b)))],
      ["deleteCard", (b) => throwAwayCard(b, pick(cardIds(b)))],
      ["restore", (b) => (trash.length > 0 ? pick(trash)(b) : b)],
      ["restore", (b) => (trash.length > 0 ? pick(trash)(b) : b)],
      ["moveCard", (b) => moveCard(b, pick(cardIds(b)), pick(columnIds(b)), pick([null, ...cardIds(b)]))],
      ["moveColumn", (b) => moveColumn(b, pick(columnIds(b)), pick(INDEXES))],
      ["updateCard", (b) => updateCard(b, pick(cardIds(b)), changes(), random() < 0.3 ? pick(columnIds(b)) : undefined)],
    ];

    let board = seedBoard("2026-12-12", newId);
    for (let step = 1; step <= 400; step++) {
      const [name, run] = pick(steps);
      const next = run(board);
      expect(parseBoard(JSON.stringify(next)), `seed ${seed}, step ${step}: ${name}`).toEqual(next);
      board = next;
    }
  });
});
