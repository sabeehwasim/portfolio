"use client";

import { useState, useSyncExternalStore } from "react";
import * as rules from "./board";
import { type Board, type Card, type Filters, NO_FILTERS } from "./board";
import { localToday } from "./dates";
import { type LoadNotice, STORAGE_KEY, loadBoard, parseBoard, saveBoard } from "./storage";

/**
 * The last deletion, kept so it can be taken back: the message to show, the board from before it, and what it
 * brings back, so the page can put focus on it.
 */
export type Undo = { id: number; message: string; board: Board; restores: { kind: "card" | "column"; id: string } };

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
 * and replaced when another tab saves. Only a deletion can be undone, and only until the next change.
 */
function createBoardStore() {
  let state: State | null = null;
  let storage: Storage | null = null;
  let undoCount = 0;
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

  /** Saves a changed board and tells the page. An unchanged board changes nothing, so an Undo on offer stays. */
  function commit(board: Board, undo: Omit<Undo, "id"> | null = null): boolean {
    const current = read();
    if (board === current.board) return false;
    const saved = saveBoard(storage, board);
    const notice = saved ? (current.notice === "unsaved" ? null : current.notice) : "unsaved";
    set({ ...current, board, notice, undo: undo && { id: ++undoCount, ...undo } });
    return true;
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
        // Keep the board from the first visit, so the sample's due dates don't move on the next one.
        const current = read();
        if (current.notice !== "unsaved" && !saveBoard(storage, current.board)) set({ ...current, notice: "unsaved" });
      }
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0) window.removeEventListener("storage", onStorage);
      };
    },
    move: (cardId: string, toColumnId: string, beforeCardId: string | null) =>
      commit(rules.moveCard(read().board, cardId, toColumnId, beforeCardId)),
    moveColumn: (columnId: string, toIndex: number) => commit(rules.moveColumn(read().board, columnId, toIndex)),
    add: (columnId: string, title: string) => commit(rules.addCard(read().board, columnId, title, newId)),
    update: (cardId: string, changes: CardChanges, toColumnId?: string) =>
      commit(rules.updateCard(read().board, cardId, changes, toColumnId)),
    remove(cardId: string) {
      const { board } = read();
      const card = board.cards[cardId];
      if (!card) return false;
      const message = `Deleted ‘${card.title}’.`;
      return commit(rules.deleteCard(board, cardId), { message, board, restores: { kind: "card", id: cardId } });
    },
    addColumn: (title: string) => commit(rules.addColumn(read().board, title, newId)),
    renameColumn: (columnId: string, title: string) => commit(rules.renameColumn(read().board, columnId, title)),
    removeColumn(columnId: string) {
      const { board } = read();
      const column = board.columns.find((c) => c.id === columnId);
      if (!column) return false;
      const message = `Deleted ‘${column.title}’.`;
      return commit(rules.deleteColumn(board, columnId), { message, board, restores: { kind: "column", id: columnId } });
    },
    undoLast() {
      const { undo } = read();
      return undo ? commit(undo.board) : false;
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
    add: store.add,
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
