"use client";

import { useDroppable } from "@dnd-kit/core";
import { SortableContext, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useId, useRef, useState } from "react";
import { BOARD_LIMITS, type Board, type Column } from "../board";
import { AddCard } from "./AddCard";
import { type ColumnAction, ColumnMenu } from "./ColumnMenu";
import { CardOverlay, GripIcon, TaskCard } from "./TaskCard";

/** The id of a column's drop area for cards: the whole column, so a card can land in an empty one. */
export const listId = (columnId: string) => `list:${columnId}`;

export type Dragging = "card" | "column" | null;

const PANEL = "flex w-[17rem] shrink-0 flex-col rounded-[14px] border border-dw-line bg-dw-line/45";
const HANDLE = "grid size-7 shrink-0 place-items-center rounded-md text-dw-muted";

/** The column's name, edited in place: Enter or leaving the field keeps it, Escape keeps the old one. */
function RenameField({
  title,
  onDone,
}: {
  title: string;
  onDone: (title: string | null, how: "keyboard" | "blur") => void;
}) {
  const [value, setValue] = useState(title);
  const finished = useRef(false);
  const inputId = useId();

  function finish(next: string | null, how: "keyboard" | "blur") {
    if (finished.current) return;
    finished.current = true;
    onDone(next, how);
  }

  return (
    <form
      className="min-w-0 flex-1"
      onSubmit={(event) => {
        event.preventDefault();
        finish(value, "keyboard");
      }}
    >
      <label htmlFor={inputId} className="sr-only">
        Column name
      </label>
      <input
        id={inputId}
        autoFocus
        autoComplete="off"
        value={value}
        maxLength={BOARD_LIMITS.columnTitle}
        onFocus={(event) => event.currentTarget.select()}
        onChange={(event) => setValue(event.target.value)}
        onBlur={() => finish(value, "blur")}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.preventDefault();
            finish(null, "keyboard");
          }
        }}
        className="w-full rounded-md border border-dw-line bg-dw-surface px-2 py-1 text-[15px] font-bold"
      />
    </form>
  );
}

/**
 * A column: its handle, name, card count and menu, then its cards and "Add a card". While something is dragged,
 * only the right kind of target takes it: columns for a column, cards and column drop areas for a card.
 */
export function BoardColumn({
  column,
  board,
  visibleIds,
  today,
  index,
  total,
  dragging,
  full,
  onOpen,
  onAdd,
  onRename,
  onMenu,
}: {
  column: Column;
  board: Board;
  visibleIds: string[];
  today: string;
  index: number;
  total: number;
  dragging: Dragging;
  full: boolean;
  onOpen: (cardId: string) => void;
  onAdd: (title: string) => boolean | string;
  onRename: (title: string) => void;
  onMenu: (action: Exclude<ColumnAction, "rename">) => void;
}) {
  const titleId = useId();
  const header = useRef<HTMLDivElement>(null);
  const [renaming, setRenaming] = useState(false);
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: column.id,
    data: { type: "column" },
    disabled: { droppable: dragging === "card" },
    attributes: { roleDescription: "drag handle" },
  });
  const { setNodeRef: setDropAreaRef } = useDroppable({
    id: listId(column.id),
    data: { type: "list", columnId: column.id },
    disabled: dragging === "column",
  });
  const hidden = column.cardIds.length - visibleIds.length;

  return (
    <section
      ref={setNodeRef}
      data-column={column.id}
      aria-labelledby={titleId}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={`${PANEL} snap-start ${isDragging ? "border-dashed border-dw-ink/30 bg-transparent *:invisible" : ""}`}
    >
      <div ref={setDropAreaRef} className="flex flex-1 flex-col p-2">
        <div ref={header} className="flex min-h-9 items-center gap-1 pb-1.5">
          <button
            ref={setActivatorNodeRef}
            type="button"
            {...attributes}
            {...listeners}
            aria-label={`Move the ${column.title} column`}
            className={`${HANDLE} cursor-grab touch-none hover:bg-dw-surface hover:text-dw-ink`}
          >
            <GripIcon />
          </button>
          <h2
            id={titleId}
            className={renaming ? "sr-only" : "min-w-0 flex-1 truncate text-[15px] font-bold tracking-[-0.01em]"}
          >
            {column.title}
          </h2>
          {renaming && (
            <RenameField
              title={column.title}
              onDone={(title, how) => {
                if (title !== null) onRename(title);
                setRenaming(false);
                if (how === "keyboard") {
                  requestAnimationFrame(() =>
                    header.current?.querySelector<HTMLButtonElement>("[aria-haspopup=menu]")?.focus(),
                  );
                }
              }}
            />
          )}
          <span aria-hidden="true" className="px-1 text-[12px] font-semibold text-dw-muted tabular-nums">
            {hidden > 0 ? `${visibleIds.length} of ${column.cardIds.length}` : column.cardIds.length}
          </span>
          <ColumnMenu
            title={column.title}
            isFirst={index === 0}
            isLast={index === total - 1}
            onAction={(action) => (action === "rename" ? setRenaming(true) : onMenu(action))}
          />
        </div>
        <SortableContext items={visibleIds} strategy={verticalListSortingStrategy}>
          <ul aria-labelledby={titleId} className="flex flex-col gap-2">
            {visibleIds.map((id) => (
              <TaskCard
                key={id}
                card={board.cards[id]}
                columnId={column.id}
                today={today}
                dropDisabled={dragging === "column"}
                onOpen={onOpen}
              />
            ))}
          </ul>
        </SortableContext>
        {visibleIds.length === 0 && (
          <p className="rounded-[10px] border border-dashed border-dw-ink/20 px-3 py-4 text-center text-[13px] text-dw-muted">
            {hidden > 0 ? "No cards match the filters." : "No cards yet."}
          </p>
        )}
        <div className="mt-2">
          <AddCard columnId={column.id} full={full} onAdd={onAdd} />
        </div>
      </div>
    </section>
  );
}

/** The column that follows the pointer while it's dragged. */
export function ColumnOverlay({ column, board, visibleIds, today }: { column: Column; board: Board; visibleIds: string[]; today: string }) {
  return (
    <div aria-hidden="true" className={`${PANEL} h-full rotate-2 cursor-grabbing p-2 shadow-[0_12px_32px_rgb(17_20_24/0.18)]`}>
      <div className="flex min-h-9 items-center gap-1 pb-1.5">
        <span className={HANDLE}>
          <GripIcon />
        </span>
        <p className="min-w-0 flex-1 truncate text-[15px] font-bold tracking-[-0.01em]">{column.title}</p>
      </div>
      <div className="flex flex-col gap-2 overflow-hidden">
        {visibleIds.map((id) => (
          <CardOverlay key={id} card={board.cards[id]} today={today} tilt={false} />
        ))}
      </div>
    </div>
  );
}
