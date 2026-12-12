"use client";

import {
  type Announcements,
  type CollisionDetection,
  DndContext,
  type DataRef,
  type DragCancelEvent,
  type DragEndEvent,
  type DragOverEvent,
  DragOverlay,
  type DragStartEvent,
  KeyboardSensor,
  MeasuringStrategy,
  MouseSensor,
  type Over,
  TouchSensor,
  type UniqueIdentifier,
  closestCenter,
  closestCorners,
  getFirstCollision,
  pointerWithin,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  horizontalListSortingStrategy,
  sortableKeyboardCoordinates,
} from "@dnd-kit/sortable";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { outlineButton } from "@/features/dashboard/components/styles";
import { useReducedMotion } from "@/lib/use-reduced-motion";
import {
  DRAG_INSTRUCTIONS,
  describeCancel,
  describeColumnCancel,
  describeColumnDrop,
  describeColumnOver,
  describeColumnPickUp,
  describeDrop,
  describeOver,
  describePickUp,
} from "../announcements";
import { BOARD_LIMITS, type Board, type Card, type Column, columnOfCard, countCards, moveCard, visibleCardIds } from "../board";
import { type BoardApi, useBoard } from "../use-board";
import { AddColumn } from "./AddCard";
import { BoardColumn, ColumnOverlay } from "./BoardColumn";
import { BoardSkeleton } from "./BoardSkeleton";
import { CardDialog } from "./CardDialog";
import { ConfirmDialog } from "./ConfirmDialog";
import { FilterBar } from "./FilterBar";
import { CardOverlay } from "./TaskCard";
import { UndoToast } from "./UndoToast";

const NOTICES = {
  unreadable: "Your saved board couldn't be read, so the sample board is back.",
  unsaved: "This browser isn't saving the board, so changes last until you close the tab.",
} as const;

/** Puts focus on an element once the page has caught up with a change, such as a card moved by its dialog. */
function focusSoon(selector: string) {
  requestAnimationFrame(() => document.querySelector<HTMLElement>(selector)?.focus());
}

// Every id is a UUID or one the saved board's check let through (letters, digits, - and _), so it's safe in a selector.
const cardButton = (cardId: string) => `[data-open-card="${cardId}"]`;
const columnMenuButton = (columnId: string) => `[data-column="${columnId}"] [aria-haspopup="menu"]`;

type DragKind = "card" | "column";
/** What a draggable or a drop target is: a "card", a "column", or a column's "list" of cards. */
const kindOf = (item: { data: DataRef } | null): string | undefined => item?.data.current?.type;

/**
 * Dotwell's team board: filters over it, the columns and their cards, and the dialogs and the Undo offer that go
 * with them. Before the browser has read the visitor's board, a quiet skeleton holds its place.
 */
export function TaskBoard() {
  const b = useBoard();
  const [confirmReset, setConfirmReset] = useState(false);
  const board = b.board;
  const total = board ? countCards(board) : 0;
  const shown = board
    ? board.columns.reduce((sum, column) => sum + visibleCardIds(column, board, b.filters, b.today).length, 0)
    : 0;

  function addColumn(title: string) {
    if (!b.addColumn(title)) return false;
    // The new column is the last one, often past the board's right edge: bring it into view.
    requestAnimationFrame(() => {
      const scroller = document.querySelector("[data-board]");
      if (scroller) scroller.scrollLeft = scroller.scrollWidth;
    });
    return true;
  }

  function undo() {
    const deleted = b.undo?.deleted;
    if (!deleted || !b.undoLast()) return;
    focusSoon(deleted.kind === "card" ? cardButton(deleted.card.id) : columnMenuButton(deleted.column.id));
  }

  return (
    <>
      <FilterBar
        filters={b.filters}
        shown={shown}
        total={total}
        disabled={!b.ready}
        onChange={b.setFilters}
      >
        <AddColumn
          full={board !== null && board.columns.length >= BOARD_LIMITS.columns}
          disabled={board === null}
          className={`${outlineButton} h-9 px-3.5 text-[13px]`}
          onAdd={addColumn}
        />
        <button
          type="button"
          disabled={!b.ready}
          aria-haspopup="dialog"
          onClick={() => setConfirmReset(true)}
          className={`${outlineButton} h-9 px-3.5 text-[13px]`}
        >
          Reset board
        </button>
      </FilterBar>
      <div role="status">
        {b.notice && (
          <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-[10px] border border-dw-line bg-dw-surface px-4 py-3 font-semibold">
            <p className="flex-1">{NOTICES[b.notice]}</p>
            {b.notice === "unreadable" && (
              <button
                type="button"
                onClick={b.dismissNotice}
                className="rounded-md text-dw-link underline underline-offset-2 hover:decoration-2"
              >
                Dismiss
              </button>
            )}
          </div>
        )}
      </div>
      {board ? <BoardView b={b} board={board} /> : <BoardSkeleton />}
      {confirmReset && (
        <ConfirmDialog
          title="Bring back the sample board?"
          body="Your changes will be lost."
          confirmLabel="Reset board"
          onConfirm={b.reset}
          onClose={() => setConfirmReset(false)}
        />
      )}
      <UndoToast undo={b.undo} onUndo={undo} onDismiss={b.dismissUndo} />
    </>
  );
}

function BoardView({ b, board }: { b: BoardApi; board: Board }) {
  const { filters, today } = b;
  const dndId = useId();
  const reduceMotion = useReducedMotion();
  const [dragging, setDragging] = useState<{ kind: DragKind; id: string } | null>(null);
  // While a card is dragged it moves between columns in a preview; the board itself changes once, on the drop.
  const [preview, setPreview] = useState<Board | null>(null);
  const previewRef = useRef<Board | null>(null);
  const start = useRef<{ columnTitle: string; position: number } | null>(null);
  const said = useRef<string | undefined>(undefined);
  const spokenPlace = useRef<string | null>(null);
  const lastOverId = useRef<UniqueIdentifier | null>(null);
  const recentlyMoved = useRef(false);
  const [editing, setEditing] = useState<{ card: Card; columnId: string } | null>(null);
  const [confirmColumn, setConfirmColumn] = useState<Column | null>(null);
  const afterClose = useRef<string | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  // The board keeps its height while something is dragged: a card leaving the tallest column would otherwise
  // shorten every column under the pointer, and the card would jump back.
  const [heldHeight, setHeldHeight] = useState<number | null>(null);
  const freezeHeight = () => setHeldHeight(scroller.current?.offsetHeight ?? null);

  const shown = preview ?? board;
  const full = countCards(board) >= BOARD_LIMITS.cards;

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  // Once a card has moved columns, the layout shifts under the pointer for a frame; until it settles, collisions
  // keep pointing at the card itself rather than at whatever slid beneath it.
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      recentlyMoved.current = false;
    });
    return () => cancelAnimationFrame(frame);
  }, [preview]);

  // A column follows the nearest column. A card follows the card or the column under the pointer, or the nearest
  // one for the keyboard; over a column that has cards, it takes the closest of those cards.
  const collisionDetection: CollisionDetection = useCallback((args) => {
    if (kindOf(args.active) === "column") {
      return closestCenter({
        ...args,
        droppableContainers: args.droppableContainers.filter((container) => kindOf(container) === "column"),
      });
    }
    const targets = args.droppableContainers.filter((container) => {
      const kind = kindOf(container);
      return kind === "card" || kind === "list";
    });
    const narrowed = { ...args, droppableContainers: targets };
    let hits = pointerWithin(narrowed);
    // Above or below the columns, the pointer still means the column it's in line with.
    const pointer = args.pointerCoordinates;
    if (hits.length === 0 && pointer) {
      const inLine = targets.find((container) => {
        const rect = args.droppableRects.get(container.id);
        return kindOf(container) === "list" && rect !== undefined && pointer.x >= rect.left && pointer.x <= rect.right;
      });
      if (inLine) hits = [{ id: inLine.id }];
    }
    let overId = getFirstCollision(hits.length > 0 ? hits : closestCorners(narrowed), "id");
    if (overId != null) {
      const list = targets.find((container) => container.id === overId && kindOf(container) === "list");
      if (list) {
        const inColumn = targets.filter(
          (container) =>
            kindOf(container) === "card" && container.data.current?.columnId === list.data.current?.columnId,
        );
        if (inColumn.length > 0) overId = closestCenter({ ...args, droppableContainers: inColumn })[0]?.id ?? overId;
      }
      lastOverId.current = overId;
      return [{ id: overId }];
    }
    if (recentlyMoved.current) lastOverId.current = args.active.id;
    return lastOverId.current ? [{ id: lastOverId.current }] : [];
  }, []);

  // What screen readers hear comes from the drag handlers below, which know the board.
  const announcements = useMemo<Announcements>(() => {
    const say = () => said.current;
    return { onDragStart: say, onDragOver: say, onDragEnd: say, onDragCancel: say };
  }, []);

  const visible = (value: Board, column: Column) => visibleCardIds(column, value, filters, today);

  /**
   * Says where the dragged thing would land, but only when that place changes: the drag reports the starting place
   * too, and saying it again would cut off "Picked up".
   */
  function sayPlace(place: string, words: string) {
    if (place === spokenPlace.current) return;
    spokenPlace.current = place;
    said.current = words;
  }

  /** Where a card is among the cards showing in its column, counted from 1. */
  function placeOf(value: Board, cardId: string) {
    const column = columnOfCard(value, cardId);
    if (!column) return null;
    const ids = visible(value, column);
    return { column, position: ids.indexOf(cardId) + 1, total: ids.length };
  }

  /** The board as it would be if the card were dropped now: a move within its column follows the sorted order. */
  function settle(value: Board, cardId: string, over: Over | null): Board {
    if (!over || over.id === cardId || kindOf(over) !== "card") return value;
    const column = columnOfCard(value, cardId);
    if (!column || !column.cardIds.includes(String(over.id))) return value;
    const ids = visible(value, column);
    const order = arrayMove(ids, ids.indexOf(cardId), ids.indexOf(String(over.id)));
    return moveCard(value, cardId, column.id, order[order.indexOf(cardId) + 1] ?? null);
  }

  /** Whether a card being dragged sits in the lower half of the card it's over. */
  function landsBelow({ active, over, activatorEvent }: DragOverEvent): boolean {
    const rect = active.rect.current.translated;
    if (!over || !rect) return false;
    const middle = over.rect.top + over.rect.height / 2;
    // The keyboard lines the card up with the top of its target, so only its top edge says which side it's on.
    return activatorEvent instanceof KeyboardEvent ? rect.top > middle : rect.top + rect.height / 2 > middle;
  }

  function finish() {
    previewRef.current = null;
    lastOverId.current = null;
    start.current = null;
    spokenPlace.current = null;
    setPreview(null);
    setDragging(null);
    setHeldHeight(null);
  }

  function onDragStart({ active }: DragStartEvent) {
    const id = String(active.id);
    if (kindOf(active) === "column") {
      const index = board.columns.findIndex((column) => column.id === id);
      if (index === -1) return;
      start.current = { columnTitle: board.columns[index].title, position: index + 1 };
      spokenPlace.current = String(index);
      said.current = describeColumnPickUp(board.columns[index].title, index + 1, board.columns.length);
      freezeHeight();
      setDragging({ kind: "column", id });
      return;
    }
    const place = placeOf(board, id);
    if (!place) return;
    start.current = { columnTitle: place.column.title, position: place.position };
    spokenPlace.current = `${place.column.id}:${place.position}:${place.total}`;
    said.current = describePickUp(board.cards[id].title, place.column.title, place.position, place.total);
    previewRef.current = board;
    freezeHeight();
    setDragging({ kind: "card", id });
  }

  function onDragOver(event: DragOverEvent) {
    const { active, over } = event;
    const id = String(active.id);
    if (kindOf(active) === "column") {
      const index = over ? board.columns.findIndex((column) => column.id === over.id) : -1;
      const title = board.columns.find((column) => column.id === id)?.title;
      if (index !== -1 && title) sayPlace(String(index), describeColumnOver(title, index + 1, board.columns.length));
      return;
    }
    if (!over) return;
    const current = previewRef.current ?? board;
    const from = columnOfCard(current, id);
    const toId = kindOf(over) === "list" ? String(over.data.current?.columnId) : columnOfCard(current, String(over.id))?.id;
    let next = current;
    if (from && toId && from.id !== toId) {
      // Into another column: before the card it's over, or after it when it's in that card's lower half.
      let before: string | null = null;
      const to = current.columns.find((column) => column.id === toId);
      if (to && kindOf(over) === "card") {
        const ids = visible(current, to);
        before = landsBelow(event) ? (ids[ids.indexOf(String(over.id)) + 1] ?? null) : String(over.id);
      }
      next = moveCard(current, id, toId, before);
      if (next !== current) {
        previewRef.current = next;
        setPreview(next);
        recentlyMoved.current = true;
      }
    }
    const place = placeOf(settle(next, id, over), id);
    if (place) {
      sayPlace(`${place.column.id}:${place.position}:${place.total}`, describeOver(place.column.title, place.position, place.total));
    }
  }

  function onDragEnd({ active, over }: DragEndEvent) {
    const id = String(active.id);
    if (kindOf(active) === "column") {
      const from = board.columns.findIndex((column) => column.id === id);
      const to = over ? board.columns.findIndex((column) => column.id === over.id) : -1;
      const at = to === -1 ? from : to;
      if (from !== -1) {
        if (at !== from) b.moveColumn(id, at);
        said.current = describeColumnDrop(board.columns[from].title, at + 1, board.columns.length);
      }
      finish();
      return;
    }
    const final = settle(previewRef.current ?? board, id, over);
    const column = columnOfCard(final, id);
    const place = placeOf(final, id);
    if (column && place) {
      b.move(id, column.id, column.cardIds[column.cardIds.indexOf(id) + 1] ?? null);
      said.current = describeDrop(final.cards[id].title, place.column.title, place.position, place.total);
    }
    finish();
  }

  function onDragCancel({ active }: DragCancelEvent) {
    const id = String(active.id);
    const from = start.current;
    if (from && kindOf(active) === "column") {
      const title = board.columns.find((column) => column.id === id)?.title;
      said.current = title ? describeColumnCancel(title, from.position) : undefined;
    } else if (from && board.cards[id]) {
      said.current = describeCancel(board.cards[id].title, from.columnTitle);
    }
    finish();
  }

  const openCard = (cardId: string) => {
    const card = board.cards[cardId];
    const column = columnOfCard(board, cardId);
    if (card && column) setEditing({ card, columnId: column.id });
  };

  function columnAction(column: Column, index: number, action: "left" | "right" | "delete") {
    if (action === "left") b.moveColumn(column.id, index - 1);
    else if (action === "right") b.moveColumn(column.id, index + 1);
    else if (column.cardIds.length > 0) setConfirmColumn(column);
    else if (b.removeColumn(column.id)) focusSoon("[data-add-column]");
  }

  const draggedCard = dragging?.kind === "card" ? shown.cards[dragging.id] : undefined;
  const draggedColumn = dragging?.kind === "column" ? shown.columns.find((c) => c.id === dragging.id) : undefined;

  return (
    <>
      <DndContext
        id={dndId}
        sensors={sensors}
        collisionDetection={collisionDetection}
        measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}
        accessibility={{ announcements, screenReaderInstructions: { draggable: DRAG_INSTRUCTIONS } }}
        onDragStart={onDragStart}
        onDragOver={onDragOver}
        onDragEnd={onDragEnd}
        onDragCancel={onDragCancel}
      >
        <div
          ref={scroller}
          data-board=""
          style={heldHeight === null ? undefined : { minHeight: heldHeight }}
          className={`relative -mx-5 flex gap-3 overflow-x-auto scroll-px-5 px-5 pt-1 pb-4 md:mx-0 md:scroll-px-0 md:px-0 ${dragging ? "" : "snap-x snap-mandatory sm:snap-none"}`}
        >
          <SortableContext items={shown.columns.map((column) => column.id)} strategy={horizontalListSortingStrategy}>
            {shown.columns.map((column, index) => (
              <BoardColumn
                key={column.id}
                column={column}
                board={shown}
                visibleIds={visible(shown, column)}
                today={today}
                index={index}
                total={shown.columns.length}
                dragging={dragging?.kind ?? null}
                full={full}
                onOpen={openCard}
                onAdd={(title) => {
                  const added = b.add(column.id, title);
                  return added && (added.shown || "Added. The filters hide it.");
                }}
                onRename={(title) => b.renameColumn(column.id, title)}
                onMenu={(action) => columnAction(column, index, action)}
              />
            ))}
          </SortableContext>
        </div>
        <DragOverlay dropAnimation={reduceMotion ? null : undefined}>
          {/* dnd-kit measures the overlay's only child, so the tilt sits one level down, off the measured box. */}
          {draggedCard || draggedColumn ? (
            <div className="h-full">
              {draggedCard ? <CardOverlay card={draggedCard} today={today} /> : null}
              {draggedColumn ? (
                <ColumnOverlay column={draggedColumn} board={shown} visibleIds={visible(shown, draggedColumn)} today={today} />
              ) : null}
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>
      {editing && (
        <CardDialog
          card={editing.card}
          columnId={editing.columnId}
          columns={board.columns}
          onSave={(changes, toColumnId) => {
            b.update(editing.card.id, changes, toColumnId === editing.columnId ? undefined : toColumnId);
          }}
          onDelete={() => {
            if (b.remove(editing.card.id)) afterClose.current = `[data-add-card="${editing.columnId}"]`;
          }}
          onClose={() => {
            focusSoon(afterClose.current ?? cardButton(editing.card.id));
            afterClose.current = null;
            setEditing(null);
          }}
        />
      )}
      {confirmColumn && (
        <ConfirmDialog
          title={`Delete ${confirmColumn.title} and its ${confirmColumn.cardIds.length} ${confirmColumn.cardIds.length === 1 ? "card" : "cards"}?`}
          body="You can undo this straight after."
          confirmLabel="Delete column"
          onConfirm={() => {
            if (b.removeColumn(confirmColumn.id)) afterClose.current = "[data-add-column]";
          }}
          onClose={() => {
            if (afterClose.current) focusSoon(afterClose.current);
            afterClose.current = null;
            setConfirmColumn(null);
          }}
        />
      )}
    </>
  );
}
