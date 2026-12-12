import { z } from "zod";
import { BOARD_LIMITS, type Board, LABELS, type LabelId, PEOPLE, type PersonId, seedBoard } from "./board";

/** The board's key in localStorage. A new shape gets a new key, so an old board is never read as a new one. */
export const STORAGE_KEY = "dotwell-board:v1";

export type LoadNotice = "unreadable" | "unsaved";

// The page's ids are UUIDs. Anything outside letters, digits, - and _ is refused, so an id can always sit inside the
// page's own selectors (focus goes back to a card or a column by its id).
const ID = z.string().regex(/^[A-Za-z0-9_-]{1,100}$/);
const title = (max: number) => z.string().max(max).regex(/\S/);

// A label, person or due date that can't be read is read as none: one bad field never costs the visitor the board.
const CARD = z.object({
  id: ID,
  title: title(BOARD_LIMITS.title),
  notes: z.string().max(BOARD_LIMITS.notes),
  label: z
    .enum(Object.keys(LABELS) as [LabelId, ...LabelId[]])
    .nullable()
    .catch(null),
  person: z
    .enum(Object.keys(PEOPLE) as [PersonId, ...PersonId[]])
    .nullable()
    .catch(null),
  due: z.iso.date().nullable().catch(null),
});

const COLUMN = z.object({ id: ID, title: title(BOARD_LIMITS.columnTitle), cardIds: z.array(ID) });

/**
 * Every card sits in exactly one column, under its own id, and the columns' ids are unique: anything else would hide
 * cards or show one twice.
 */
function holdsTogether(board: { columns: { id: string; cardIds: string[] }[]; cards: Record<string, { id: string }> }) {
  const cardIds = Object.keys(board.cards);
  const placed = board.columns.flatMap((column) => column.cardIds);
  const columnIds = board.columns.map((column) => column.id);
  return (
    cardIds.length <= BOARD_LIMITS.cards &&
    cardIds.every((id) => board.cards[id].id === id) &&
    new Set(columnIds).size === columnIds.length &&
    new Set(placed).size === placed.length &&
    placed.length === cardIds.length &&
    placed.every((id) => Object.hasOwn(board.cards, id))
  );
}

const BOARD = z
  .object({
    version: z.literal(1),
    columns: z.array(COLUMN).max(BOARD_LIMITS.columns),
    cards: z.record(ID, CARD),
  })
  .refine(holdsTogether);

/** A stored board, or null when it's missing or doesn't pass every check. */
export function parseBoard(json: string | null): Board | null {
  if (json === null) return null;
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    return null;
  }
  const result = BOARD.safeParse(data);
  return result.success ? result.data : null;
}

/**
 * The board to show: the stored one, or the sample board. The notice says why a visitor's own board isn't back: it
 * couldn't be read, or the browser won't store anything.
 */
export function loadBoard(
  storage: Pick<Storage, "getItem"> | null,
  today: string,
  newId: () => string,
): { board: Board; notice: LoadNotice | null } {
  if (!storage) return { board: seedBoard(today, newId), notice: "unsaved" };
  let stored: string | null;
  try {
    stored = storage.getItem(STORAGE_KEY);
  } catch {
    return { board: seedBoard(today, newId), notice: "unsaved" };
  }
  if (stored === null) return { board: seedBoard(today, newId), notice: null };
  const board = parseBoard(stored);
  return board ? { board, notice: null } : { board: seedBoard(today, newId), notice: "unreadable" };
}

/** Saves the board; false when the browser refuses (private mode, or a full quota). */
export function saveBoard(storage: Pick<Storage, "setItem"> | null, board: Board): boolean {
  if (!storage) return false;
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(board));
    return true;
  } catch {
    return false;
  }
}
