/**
 * Dotwell's team board as a plain value: columns that list card ids in order, and the cards themselves. Every change
 * returns a new board, or the very same board when nothing changed, so the page can skip saving and announcing it.
 * Dates are `YYYY-MM-DD` strings compared as strings; "today" always comes from the caller.
 */
import { z } from "zod";

export type LabelId = "shop" | "website" | "wholesale" | "marketing";
export type PersonId = "maya" | "jonah" | "priya" | "leo";

export type Card = {
  id: string;
  title: string;
  notes: string;
  label: LabelId | null;
  person: PersonId | null;
  /** `YYYY-MM-DD`, or null for no due date. */
  due: string | null;
};
export type Column = { id: string; title: string; cardIds: string[] };
export type Board = { version: 1; columns: Column[]; cards: Record<string, Card> };

export type DueFilter = "any" | "overdue" | "week";
export type Filters = { text: string; label: LabelId | "all"; person: PersonId | "all"; due: DueFilter };
export type DueStatus = "overdue" | "today" | "soon" | "later";

export const NO_FILTERS: Filters = { text: "", label: "all", person: "all", due: "any" };

export const LABELS: Record<LabelId, string> = {
  shop: "Shop",
  website: "Website",
  wholesale: "Wholesale",
  marketing: "Marketing",
};

export const PEOPLE: Record<PersonId, { name: string; initials: string }> = {
  maya: { name: "Maya Chen", initials: "MC" },
  jonah: { name: "Jonah Reed", initials: "JR" },
  priya: { name: "Priya Nair", initials: "PN" },
  leo: { name: "Leo Alvarez", initials: "LA" },
};

export const BOARD_LIMITS = { columns: 10, cards: 300, title: 120, notes: 1000, columnTitle: 40 } as const;

/** A date plus some days. Worked out in UTC, so no time zone can shift it. */
function addDays(date: string, days: number): string {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

type SampleCard = Omit<Card, "id" | "due"> & { dueIn?: number };

// The shop's week, with due dates counted from the visitor's first day, so something is always overdue and due today.
const SAMPLE: { title: string; cards: SampleCard[] }[] = [
  {
    title: "Ideas",
    cards: [
      { title: "Gift wrapping at checkout", notes: "", label: "website", person: null },
      { title: "A stall at the winter market", notes: "", label: "marketing", person: null },
      { title: "Refillable planner inserts", notes: "", label: "shop", person: null },
    ],
  },
  {
    title: "To do",
    cards: [
      {
        title: "Reorder kraft mailers from Northbeam",
        notes: "We're down to the last two boxes of the large size.",
        label: "shop",
        person: "jonah",
        dueIn: 2,
      },
      { title: "Photograph the spring notebooks", notes: "", label: "marketing", person: "maya", dueIn: 5 },
      {
        title: "Answer Fernhill Books' wholesale enquiry",
        notes: "They asked for a price list and our minimum order.",
        label: "wholesale",
        person: "leo",
        dueIn: -1,
      },
      {
        title: "Fix the size chart link",
        notes: "The link on the notebook pages still opens the old chart.",
        label: "website",
        person: "priya",
        dueIn: 0,
      },
    ],
  },
  {
    title: "Doing",
    cards: [
      { title: "Write descriptions for the A5 planners", notes: "", label: "website", person: "priya" },
      {
        title: "Count stock before the holiday rush",
        notes: "Planners and notebooks first, then the gift wrap.",
        label: "shop",
        person: "jonah",
        dueIn: 1,
      },
    ],
  },
  {
    title: "Done",
    cards: [
      { title: "Pay the Harbor & Pine freight invoice", notes: "", label: "shop", person: "maya" },
      { title: "Put up the holiday shipping banner", notes: "", label: "website", person: "priya" },
      { title: "Send samples to Corner Stationers", notes: "", label: "wholesale", person: "leo" },
    ],
  },
];

/** The sample board: four columns and twelve cards, due dates counted from `today`. */
export function seedBoard(today: string, newId: () => string): Board {
  const cards: Record<string, Card> = {};
  const columns = SAMPLE.map((sample) => {
    const id = newId();
    const cardIds = sample.cards.map(({ dueIn, ...fields }) => {
      const card: Card = { id: newId(), ...fields, due: dueIn === undefined ? null : addDays(today, dueIn) };
      cards[card.id] = card;
      return card.id;
    });
    return { id, title: sample.title, cardIds };
  });
  return { version: 1, columns, cards };
}

/** A title trimmed, or null when it's empty or longer than `max`. */
function cleanTitle(title: string, max: number): string | null {
  const trimmed = title.trim();
  return trimmed.length > 0 && trimmed.length <= max ? trimmed : null;
}

function sameOrder(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((id, index) => id === b[index]);
}

export function countCards(board: Board): number {
  return Object.keys(board.cards).length;
}

export function columnOfCard(board: Board, cardId: string): Column | undefined {
  return board.columns.find((column) => column.cardIds.includes(cardId));
}

/**
 * Moves a card into a column, before `beforeCardId`, or to the column's end when that's null. Cards a filter hides
 * keep their places, because the move only names the card it lands in front of.
 */
export function moveCard(board: Board, cardId: string, toColumnId: string, beforeCardId: string | null): Board {
  const from = columnOfCard(board, cardId);
  const to = board.columns.find((column) => column.id === toColumnId);
  if (!from || !to || beforeCardId === cardId) return board;
  if (beforeCardId !== null && !to.cardIds.includes(beforeCardId)) return board;
  const rest = to.cardIds.filter((id) => id !== cardId);
  const at = beforeCardId === null ? rest.length : rest.indexOf(beforeCardId);
  const order = [...rest.slice(0, at), cardId, ...rest.slice(at)];
  if (from === to && sameOrder(order, to.cardIds)) return board;
  return {
    ...board,
    columns: board.columns.map((column) => {
      if (column === to) return { ...column, cardIds: order };
      if (column === from) return { ...column, cardIds: column.cardIds.filter((id) => id !== cardId) };
      return column;
    }),
  };
}

/** Moves a column to `toIndex`, kept within the board. */
export function moveColumn(board: Board, columnId: string, toIndex: number): Board {
  const from = board.columns.findIndex((column) => column.id === columnId);
  if (from === -1 || !Number.isFinite(toIndex)) return board;
  const to = Math.max(0, Math.min(board.columns.length - 1, Math.trunc(toIndex)));
  if (to === from) return board;
  const columns = board.columns.filter((column) => column.id !== columnId);
  columns.splice(to, 0, board.columns[from]);
  return { ...board, columns };
}

/** Adds a card with just a title at the foot of a column, unless the board is full. */
export function addCard(board: Board, columnId: string, title: string, newId: () => string): Board {
  const clean = cleanTitle(title, BOARD_LIMITS.title);
  const column = board.columns.find((c) => c.id === columnId);
  if (!clean || !column || countCards(board) >= BOARD_LIMITS.cards) return board;
  const card: Card = { id: newId(), title: clean, notes: "", label: null, person: null, due: null };
  if (Object.hasOwn(board.cards, card.id)) return board;
  return {
    ...board,
    columns: board.columns.map((c) => (c === column ? { ...c, cardIds: [...c.cardIds, card.id] } : c)),
    cards: { ...board.cards, [card.id]: card },
  };
}

const DUE_DATE = z.iso.date();

/** A due date a saved board can hold: a real calendar day as `YYYY-MM-DD`, with a four-digit year. */
export function isDueDate(value: string): boolean {
  return DUE_DATE.safeParse(value).success;
}

/**
 * Changes a card's fields, and moves it to the end of another column when `toColumnId` names one. An empty or
 * over-long title, over-long notes, a label or person the board doesn't have, a due date that isn't a real day, or an
 * unknown column change nothing: whatever comes back, the board can always be saved and read again.
 */
export function updateCard(
  board: Board,
  cardId: string,
  changes: Partial<Omit<Card, "id">>,
  toColumnId?: string,
): Board {
  const card = board.cards[cardId];
  const from = columnOfCard(board, cardId);
  const to = toColumnId === undefined ? from : board.columns.find((column) => column.id === toColumnId);
  if (!card || !from || !to) return board;

  const next: Card = { ...card };
  if (changes.title !== undefined) {
    const clean = cleanTitle(changes.title, BOARD_LIMITS.title);
    if (!clean) return board;
    next.title = clean;
  }
  if (changes.notes !== undefined) {
    if (changes.notes.length > BOARD_LIMITS.notes) return board;
    next.notes = changes.notes;
  }
  if (changes.label !== undefined) {
    if (changes.label !== null && !Object.hasOwn(LABELS, changes.label)) return board;
    next.label = changes.label;
  }
  if (changes.person !== undefined) {
    if (changes.person !== null && !Object.hasOwn(PEOPLE, changes.person)) return board;
    next.person = changes.person;
  }
  if (changes.due !== undefined) {
    if (changes.due !== null && !isDueDate(changes.due)) return board;
    next.due = changes.due;
  }

  const edited = (Object.keys(next) as (keyof Card)[]).some((key) => next[key] !== card[key]);
  const moved = to !== from;
  if (!edited && !moved) return board;
  return {
    ...board,
    cards: edited ? { ...board.cards, [cardId]: next } : board.cards,
    columns: moved
      ? board.columns.map((column) => {
          if (column === from) return { ...column, cardIds: column.cardIds.filter((id) => id !== cardId) };
          if (column === to) return { ...column, cardIds: [...column.cardIds, cardId] };
          return column;
        })
      : board.columns,
  };
}

export function deleteCard(board: Board, cardId: string): Board {
  if (!Object.hasOwn(board.cards, cardId)) return board;
  const cards = { ...board.cards };
  delete cards[cardId];
  return {
    ...board,
    cards,
    columns: board.columns.map((column) =>
      column.cardIds.includes(cardId) ? { ...column, cardIds: column.cardIds.filter((id) => id !== cardId) } : column,
    ),
  };
}

/** Adds an empty column at the end, unless the board already has ten. */
export function addColumn(board: Board, title: string, newId: () => string): Board {
  const clean = cleanTitle(title, BOARD_LIMITS.columnTitle);
  if (!clean || board.columns.length >= BOARD_LIMITS.columns) return board;
  return { ...board, columns: [...board.columns, { id: newId(), title: clean, cardIds: [] }] };
}

export function renameColumn(board: Board, columnId: string, title: string): Board {
  const clean = cleanTitle(title, BOARD_LIMITS.columnTitle);
  const column = board.columns.find((c) => c.id === columnId);
  if (!clean || !column || column.title === clean) return board;
  return { ...board, columns: board.columns.map((c) => (c === column ? { ...c, title: clean } : c)) };
}

/** Deletes a column and every card in it. */
export function deleteColumn(board: Board, columnId: string): Board {
  const column = board.columns.find((c) => c.id === columnId);
  if (!column) return board;
  const cards = { ...board.cards };
  for (const id of column.cardIds) delete cards[id];
  return { ...board, columns: board.columns.filter((c) => c !== column), cards };
}

const clampIndex = (index: number, length: number) => Math.min(Math.max(Math.trunc(index) || 0, 0), length);

/**
 * Puts a deleted card back in its column at the place it had, or at the column's foot if the column is shorter now.
 * The same board comes back when the column is gone, the card is already there or the board has no room for it.
 */
export function restoreCard(board: Board, card: Card, columnId: string, index: number): Board {
  const column = board.columns.find((c) => c.id === columnId);
  if (!column || Object.hasOwn(board.cards, card.id) || countCards(board) >= BOARD_LIMITS.cards) return board;
  const cardIds = [...column.cardIds];
  cardIds.splice(clampIndex(index, cardIds.length), 0, card.id);
  return {
    ...board,
    cards: { ...board.cards, [card.id]: card },
    columns: board.columns.map((c) => (c === column ? { ...c, cardIds } : c)),
  };
}

/**
 * Puts a deleted column back at the place it had, with its cards in their order, or last if there are fewer columns
 * now. The same board comes back when the column or one of its cards is already there, or there's no room for it all.
 */
export function restoreColumn(board: Board, column: Column, cards: Card[], index: number): Board {
  if (board.columns.length >= BOARD_LIMITS.columns || board.columns.some((c) => c.id === column.id)) return board;
  if (cards.some((card) => Object.hasOwn(board.cards, card.id))) return board;
  if (countCards(board) + cards.length > BOARD_LIMITS.cards) return board;
  const columns = [...board.columns];
  columns.splice(clampIndex(index, columns.length), 0, { ...column, cardIds: cards.map((card) => card.id) });
  return { ...board, columns, cards: { ...board.cards, ...Object.fromEntries(cards.map((card) => [card.id, card])) } };
}

/** How soon a card is due: "soon" is within the next seven days. */
export function dueStatus(due: string | null, today: string): DueStatus | null {
  if (due === null) return null;
  if (due < today) return "overdue";
  if (due === today) return "today";
  return due <= addDays(today, 7) ? "soon" : "later";
}

/** Whether a card passes every filter: text in its title or notes, its label, its person and when it's due. */
export function cardMatches(card: Card, filters: Filters, today: string): boolean {
  const text = filters.text.trim().toLowerCase();
  if (text && !card.title.toLowerCase().includes(text) && !card.notes.toLowerCase().includes(text)) return false;
  if (filters.label !== "all" && card.label !== filters.label) return false;
  if (filters.person !== "all" && card.person !== filters.person) return false;
  const status = dueStatus(card.due, today);
  if (filters.due === "overdue") return status === "overdue";
  if (filters.due === "week") return status === "today" || status === "soon";
  return true;
}

/** A column's cards that pass the filters, in the column's order. */
export function visibleCardIds(column: Column, board: Board, filters: Filters, today: string): string[] {
  return column.cardIds.filter((id) => {
    const card = board.cards[id];
    return card !== undefined && cardMatches(card, filters, today);
  });
}
