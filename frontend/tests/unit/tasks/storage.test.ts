import { describe, expect, it } from "vitest";
import { type Board, countCards, moveColumn, seedBoard } from "@/features/tasks/board";
import { STORAGE_KEY, loadBoard, parseBoard, saveBoard } from "@/features/tasks/storage";

const TODAY = "2026-12-12";

function counter() {
  let n = 0;
  return () => `id-${n++}`;
}

function memoryStorage(initial: Record<string, string> = {}) {
  const items = new Map(Object.entries(initial));
  return {
    items,
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
  };
}

const sample = () => seedBoard(TODAY, counter());

/** The sample board with one change made to its stored form. */
function broken(change: (board: Board) => unknown): string {
  return JSON.stringify(change(sample()));
}

describe("saving the board in the browser", () => {
  it("a first visit gets the sample board and no notice", () => {
    expect(loadBoard(memoryStorage(), TODAY, counter())).toEqual({ board: sample(), notice: null });
  });

  it("a saved board comes back as it was", () => {
    const storage = memoryStorage();
    const board = sample();
    const changed = moveColumn(board, board.columns[3].id, 0);
    expect(saveBoard(storage, changed)).toBe(true);
    expect(storage.items.get(STORAGE_KEY)).toBe(JSON.stringify(changed));
    expect(loadBoard(storage, TODAY, counter())).toEqual({ board: changed, notice: null });
    expect(parseBoard(JSON.stringify(changed))).toEqual(changed);
    // The page's own ids are UUIDs.
    const real = seedBoard(TODAY, () => crypto.randomUUID());
    expect(parseBoard(JSON.stringify(real))).toEqual(real);
  });

  it.each([
    ["not JSON", "{not json"],
    ["JSON null", "null"],
    ["another version", broken((board) => ({ ...board, version: 2 }))],
    [
      "a card id missing from the cards",
      broken((board) => ({
        ...board,
        columns: board.columns.map((c, i) => (i === 0 ? { ...c, cardIds: [...c.cardIds, "ghost"] } : c)),
      })),
    ],
    [
      "a 121-character title",
      broken((board) => {
        const id = board.columns[0].cardIds[0];
        return { ...board, cards: { ...board.cards, [id]: { ...board.cards[id], title: "x".repeat(121) } } };
      }),
    ],
    [
      "a card in two columns",
      broken((board) => ({
        ...board,
        columns: board.columns.map((c, i) => (i === 1 ? { ...c, cardIds: [...c.cardIds, board.columns[0].cardIds[0]] } : c)),
      })),
    ],
    [
      "a card in no column",
      broken((board) => ({
        ...board,
        columns: board.columns.map((c, i) => (i === 0 ? { ...c, cardIds: c.cardIds.slice(1) } : c)),
      })),
    ],
    [
      "a card stored under another id",
      broken((board) => {
        const id = board.columns[0].cardIds[0];
        return { ...board, cards: { ...board.cards, [id]: { ...board.cards[id], id: "elsewhere" } } };
      }),
    ],
    [
      "eleven columns",
      broken((board) => ({
        ...board,
        columns: [...board.columns, ...Array.from({ length: 7 }, (_, i) => ({ id: `extra-${i}`, title: "More", cardIds: [] }))],
      })),
    ],
    [
      "a card id the page's selectors can't hold",
      broken((board) => {
        const id = board.columns[0].cardIds[0];
        const odd = 'card"]';
        const { [id]: card, ...rest } = board.cards;
        return {
          ...board,
          cards: { ...rest, [odd]: { ...card, id: odd } },
          columns: board.columns.map((c, i) => (i === 0 ? { ...c, cardIds: [odd, ...c.cardIds.slice(1)] } : c)),
        };
      }),
    ],
    [
      "a column id the page's selectors can't hold",
      broken((board) => ({ ...board, columns: board.columns.map((c, i) => (i === 0 ? { ...c, id: "to do" } : c)) })),
    ],
  ])("falls back to the sample board when the saved data is broken: %s", (_, raw) => {
    expect(parseBoard(raw)).toBeNull();
    expect(loadBoard(memoryStorage({ [STORAGE_KEY]: raw }), TODAY, counter())).toEqual({
      board: sample(),
      notice: "unreadable",
    });
  });

  it("a due date, label or person that can't be read is dropped, and the rest of the board comes back", () => {
    const board = sample();
    const [first, second, third] = board.columns[0].cardIds;
    const raw = JSON.stringify({
      ...board,
      cards: {
        ...board.cards,
        [first]: { ...board.cards[first], due: "20266-12-12" },
        [second]: { ...board.cards[second], label: "toString", person: "nobody" },
        [third]: { ...board.cards[third], due: "tomorrow" },
      },
    });
    expect(loadBoard(memoryStorage({ [STORAGE_KEY]: raw }), TODAY, counter())).toEqual({
      board: {
        ...board,
        cards: {
          ...board.cards,
          [first]: { ...board.cards[first], due: null },
          [second]: { ...board.cards[second], label: null, person: null },
          [third]: { ...board.cards[third], due: null },
        },
      },
      notice: null,
    });
  });

  it.each([
    [
      "reading throws",
      {
        getItem: () => {
          throw new DOMException("The operation is insecure.", "SecurityError");
        },
      },
    ],
    ["there's no storage at all", null],
  ])("a browser that refuses storage still gets a board: %s", (_, storage) => {
    const { board, notice } = loadBoard(storage, TODAY, counter());
    expect(notice).toBe("unsaved");
    expect(countCards(board)).toBe(12);
  });

  it("saving reports a refusal", () => {
    const full = {
      setItem: () => {
        throw new DOMException("The quota has been exceeded.", "QuotaExceededError");
      },
    };
    expect(saveBoard(full, sample())).toBe(false);
    expect(saveBoard(null, sample())).toBe(false);
  });
});
