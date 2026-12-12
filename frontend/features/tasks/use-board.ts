"use client";

import { useState, useSyncExternalStore } from "react";
import * as rules from "./board";
import { type Board, type Card, type Column, type Filters, NO_FILTERS } from "./board";
import { localToday } from "./dates";
import { type LoadNotice, STORAGE_KEY, loadBoard, parseBoard, saveBoard } from "./storage";

/** What a deletion took away, and where from, so Undo can put just that back whatever else has changed since. */
export type Deleted =
  | { kind: "card"; card: Card; columnId: string; index: number }
  | { kind: "column"; column: Column; cards: Card[]; index: number };

/**
 * The offer after the last deletion: the message to show and what was deleted. `deleted` is null once Undo found no
 * room for it on the board, and the message says so.
 */
export type Undo = { id: number; message: string; deleted: Deleted | null };

type State = { board: Board; today: string; notice: LoadNotice | null; undo: Undo | null };

export type CardChanges = Partial<Omit<Card, "id">>;

const newId = () => crypto.randomUUID();

function browserStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/**
 * The board in this tab. It's read from localStorage the first time the page asks for it, saved after every change,
 * and replaced when another tab saves. The last deletion can be undone: the offer stays through other changes, and
 * Undo puts back only what was deleted.
 */
function createBoardStore() {
  let state: State | null = null;
  let storage: Storage | null = null;
  let undoCount = 0;
  let midnight: ReturnType<typeof setTimeout> | undefined;
  const listeners = new Set<() => void>();

  function read(): State {
    if (state === null) {
      storage = browserStorage();
      const today = localToday();
      const { board, notice } = loadBoard(storage, today, newId);
      state = { board, today, notice, undo: null };
    }
    return state;
  }

  function set(next: State) {
    state = next;
    for (const listener of listeners) listener();
  }

  /**
   * Saves a changed board and tells the page. A deletion brings a new Undo offer and an undo takes it away; any other
   * change keeps the one on offer. An unchanged board changes nothing.
   */
  function commit(board: Board, undo?: Omit<Undo, "id"> | null): boolean {
    const current = read();
    if (board === current.board) return false;
    const saved = saveBoard(storage, board);
    const notice = saved ? (current.notice === "unsaved" ? null : current.notice) : "unsaved";
    const offer = undo === undefined ? current.undo : undo && { id: ++undoCount, ...undo };
    set({ ...current, board, notice, undo: offer });
    return true;
  }

  /** The visitor's date moved on (past midnight, or while the tab was away): due dates count from the new day. */
  function checkDay() {
    const current = read();
    const today = localToday();
    if (today !== current.today) set({ ...current, today });
  }

  // A second past the next local midnight, so the clock has surely turned.
  function armMidnight() {
    const now = new Date();
    const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    midnight = setTimeout(() => {
      checkDay();
      armMidnight();
    }, next.getTime() - now.getTime() + 1000);
  }

  // A sleeping device or a throttled tab can miss the timer: coming back to the tab catches up.
  function onVisibility() {
    if (document.visibilityState !== "hidden") checkDay();
  }

  // Another tab saved: show its board. Anything that doesn't read as a board (a broken write, a removed key) is
  // ignored, and the Undo on offer goes, because it would bring back a board the other tab has moved on from.
  function onStorage(event: StorageEvent) {
    if (event.key !== STORAGE_KEY) return;
    const board = parseBoard(event.newValue);
    if (board) set({ ...read(), board, undo: null });
  }

  return {
    read,
    subscribe(listener: () => void) {
      listeners.add(listener);
      if (listeners.size === 1) {
        window.addEventListener("storage", onStorage);
        document.addEventListener("visibilitychange", onVisibility);
        armMidnight();
        // Keep the board from the first visit, so the sample's due dates don't move on the next one.
        const current = read();
        if (current.notice !== "unsaved" && !saveBoard(storage, current.board)) set({ ...current, notice: "unsaved" });
      }
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0) {
          window.removeEventListener("storage", onStorage);
          document.removeEventListener("visibilitychange", onVisibility);
          clearTimeout(midnight);
        }
      };
    },
    move: (cardId: string, toColumnId: string, beforeCardId: string | null) =>
      commit(rules.moveCard(read().board, cardId, toColumnId, beforeCardId)),
    moveColumn: (columnId: string, toIndex: number) => commit(rules.moveColumn(read().board, columnId, toIndex)),
    /** Adds a card at the foot of a column, and gives back its id; null when nothing was added. */
    add(columnId: string, title: string): string | null {
      let made: string | null = null;
      const board = rules.addCard(read().board, columnId, title, () => (made = newId()));
      return commit(board) ? made : null;
    },
    update: (cardId: string, changes: CardChanges, toColumnId?: string) =>
      commit(rules.updateCard(read().board, cardId, changes, toColumnId)),
    remove(cardId: string) {
      const { board } = read();
      const card = board.cards[cardId];
      const column = rules.columnOfCard(board, cardId);
      if (!card || !column) return false;
      const deleted: Deleted = { kind: "card", card, columnId: column.id, index: column.cardIds.indexOf(cardId) };
      return commit(rules.deleteCard(board, cardId), { message: `Deleted ‘${card.title}’.`, deleted });
    },
    addColumn: (title: string) => commit(rules.addColumn(read().board, title, newId)),
    renameColumn: (columnId: string, title: string) => commit(rules.renameColumn(read().board, columnId, title)),
    removeColumn(columnId: string) {
      const { board } = read();
      const index = board.columns.findIndex((c) => c.id === columnId);
      if (index < 0) return false;
      const column = board.columns[index];
      const deleted: Deleted = { kind: "column", column, cards: column.cardIds.map((id) => board.cards[id]), index };
      return commit(rules.deleteColumn(board, columnId), { message: `Deleted ‘${column.title}’.`, deleted });
    },
    /** Puts the last deletion back. When the board has no room for it, the offer says so instead. */
    undoLast() {
      const current = read();
      const deleted = current.undo?.deleted;
      if (!deleted) return false;
      const restored =
        deleted.kind === "card"
          ? rules.restoreCard(current.board, deleted.card, deleted.columnId, deleted.index)
          : rules.restoreColumn(current.board, deleted.column, deleted.cards, deleted.index);
      if (restored === current.board) {
        const name = deleted.kind === "card" ? deleted.card.title : deleted.column.title;
        const message = `The board is full, so ‘${name}’ can't come back.`;
        set({ ...current, undo: { id: ++undoCount, message, deleted: null } });
        return false;
      }
      return commit(restored, null);
    },
    dismissUndo() {
      const current = read();
      if (current.undo) set({ ...current, undo: null });
    },
    dismissNotice() {
      const current = read();
      if (current.notice) set({ ...current, notice: null });
    },
    /** The sample board again, counted from today. The visitor chose it, so a notice about the old board goes. */
    reset() {
      const current = read();
      const board = rules.seedBoard(current.today, newId);
      set({ ...current, board, undo: null, notice: saveBoard(storage, board) ? null : "unsaved" });
    },
  };
}

type BoardStore = ReturnType<typeof createBoardStore>;

/**
 * The board and everything that changes it. On the server and while the page hydrates there's no board yet
 * (`ready` is false), because only the browser knows what this visitor saved.
 */
export function useBoard() {
  const [store] = useState<BoardStore>(createBoardStore);
  const state = useSyncExternalStore(store.subscribe, store.read, () => null);
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);

  return {
    ready: state !== null,
    board: state?.board ?? null,
    today: state?.today ?? "",
    notice: state?.notice ?? null,
    undo: state?.undo ?? null,
    filters,
    setFilters,
    move: store.move,
    moveColumn: store.moveColumn,
    /** Adds a card at the foot of a column: false when nothing was added, else whether the filters show it. */
    add(columnId: string, title: string): false | { shown: boolean } {
      const id = store.add(columnId, title);
      if (id === null) return false;
      const { board, today } = store.read();
      return { shown: rules.cardMatches(board.cards[id], filters, today) };
    },
    update: store.update,
    remove: store.remove,
    addColumn: store.addColumn,
    renameColumn: store.renameColumn,
    removeColumn: store.removeColumn,
    undoLast: store.undoLast,
    dismissUndo: store.dismissUndo,
    dismissNotice: store.dismissNotice,
    reset() {
      setFilters(NO_FILTERS);
      store.reset();
    },
  };
}

export type BoardApi = ReturnType<typeof useBoard>;
