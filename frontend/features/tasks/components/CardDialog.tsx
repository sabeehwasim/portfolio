"use client";

import { type FormEvent, type ReactNode, useId, useLayoutEffect, useRef, useState } from "react";
import { inkButton } from "@/features/dashboard/components/styles";
import {
  BOARD_LIMITS,
  type Card,
  type Column,
  LABELS,
  type LabelId,
  PEOPLE,
  type PersonId,
  isDueDate,
} from "../board";
import type { CardChanges } from "../use-board";

const FIELD = "mt-1.5 w-full rounded-lg border border-dw-line bg-dw-surface px-3 py-2 text-base sm:text-[14px]";
const NONE = "none";
// A date field lets the year run past four digits; a board only keeps real YYYY-MM-DD days.
const DUE_ERROR = "Enter a due date with a four-digit year.";

function left(max: number, length: number): string {
  const count = max - length;
  return `${count} ${count === 1 ? "character" : "characters"} left`;
}

function Field({ id, label, children, hint }: { id: string; label: string; children: ReactNode; hint?: ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="block font-semibold">
        {label}
      </label>
      {children}
      {hint}
    </div>
  );
}

/**
 * A card opened to edit: every field, and the Column field as the way to move a card without dragging. The form
 * is made fresh each time the dialog opens and is gone once it closes.
 */
export function CardDialog({
  card,
  columnId,
  columns,
  onSave,
  onDelete,
  onClose,
}: {
  card: Card;
  columnId: string;
  columns: Column[];
  onSave: (changes: CardChanges, toColumnId: string) => void;
  onDelete: () => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleInput = useRef<HTMLInputElement>(null);
  const dueInput = useRef<HTMLInputElement>(null);
  const [title, setTitle] = useState(card.title);
  const [notes, setNotes] = useState(card.notes);
  const [label, setLabel] = useState<string>(card.label ?? NONE);
  const [person, setPerson] = useState<string>(card.person ?? NONE);
  const [due, setDue] = useState(card.due ?? "");
  const [column, setColumn] = useState(columnId);
  const [error, setError] = useState<string | null>(null);
  const [dueError, setDueError] = useState<string | null>(null);
  const ids = {
    heading: useId(),
    title: useId(),
    titleCount: useId(),
    error: useId(),
    notes: useId(),
    notesCount: useId(),
    label: useId(),
    person: useId(),
    due: useId(),
    dueError: useId(),
    column: useId(),
  };

  useLayoutEffect(() => {
    dialog.current?.showModal();
  }, []);

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const titleProblem = title.trim() ? null : "Give the card a title.";
    const dueProblem = due && !isDueDate(due) ? DUE_ERROR : null;
    setError(titleProblem);
    setDueError(dueProblem);
    if (titleProblem || dueProblem) {
      (titleProblem ? titleInput : dueInput).current?.focus();
      return;
    }
    onSave(
      {
        title,
        notes,
        label: label === NONE ? null : (label as LabelId),
        person: person === NONE ? null : (person as PersonId),
        due: due || null,
      },
      column,
    );
    dialog.current?.close();
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby={ids.heading}
      onClose={onClose}
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-[14px] border border-dw-line bg-dw-surface text-dw-ink shadow-[0_12px_32px_rgb(17_20_24/0.18)] backdrop:bg-dw-ink/40"
    >
      <form noValidate onSubmit={save} className="grid gap-4 p-5">
        <h2 id={ids.heading} className="text-[17px] font-bold">
          Edit card
        </h2>
        <Field
          id={ids.title}
          label="Title"
          hint={
            <>
              {error && (
                <p id={ids.error} role="alert" className="mt-1.5 font-semibold text-dw-danger">
                  {error}
                </p>
              )}
              <p id={ids.titleCount} className="mt-1 text-[12px] text-dw-muted">
                {left(BOARD_LIMITS.title, title.length)}
              </p>
            </>
          }
        >
          <input
            ref={titleInput}
            id={ids.title}
            required
            autoComplete="off"
            maxLength={BOARD_LIMITS.title}
            value={title}
            onChange={(event) => {
              setTitle(event.target.value);
              if (error && event.target.value.trim()) setError(null);
            }}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${ids.error} ${ids.titleCount}` : ids.titleCount}
            className={`${FIELD} aria-[invalid=true]:border-dw-danger`}
          />
        </Field>
        <Field
          id={ids.notes}
          label="Notes"
          hint={
            <p id={ids.notesCount} className="mt-1 text-[12px] text-dw-muted">
              {left(BOARD_LIMITS.notes, notes.length)}
            </p>
          }
        >
          <textarea
            id={ids.notes}
            rows={3}
            maxLength={BOARD_LIMITS.notes}
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            aria-describedby={ids.notesCount}
            className={`${FIELD} resize-y`}
          />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id={ids.label} label="Label">
            <select id={ids.label} value={label} onChange={(event) => setLabel(event.target.value)} className={FIELD}>
              <option value={NONE}>No label</option>
              {Object.entries(LABELS).map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          </Field>
          <Field id={ids.person} label="Person">
            <select id={ids.person} value={person} onChange={(event) => setPerson(event.target.value)} className={FIELD}>
              <option value={NONE}>No one</option>
              {Object.entries(PEOPLE).map(([id, { name }]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          </Field>
          <Field
            id={ids.due}
            label="Due date"
            hint={
              dueError && (
                <p id={ids.dueError} role="alert" className="mt-1.5 font-semibold text-dw-danger">
                  {dueError}
                </p>
              )
            }
          >
            <input
              ref={dueInput}
              id={ids.due}
              type="date"
              max="9999-12-31"
              value={due}
              onChange={(event) => {
                setDue(event.target.value);
                if (dueError && (!event.target.value || isDueDate(event.target.value))) setDueError(null);
              }}
              aria-invalid={dueError ? true : undefined}
              aria-describedby={dueError ? ids.dueError : undefined}
              className={`${FIELD} aria-[invalid=true]:border-dw-danger`}
            />
          </Field>
          <Field id={ids.column} label="Column">
            <select id={ids.column} value={column} onChange={(event) => setColumn(event.target.value)} className={FIELD}>
              {columns.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              onDelete();
              dialog.current?.close();
            }}
            className="mr-auto rounded-lg px-3 py-2 font-semibold text-dw-danger hover:bg-dw-danger/10"
          >
            Delete card
          </button>
          <button
            type="button"
            onClick={() => dialog.current?.close()}
            className="rounded-lg px-4 py-2 font-semibold hover:bg-dw-page"
          >
            Cancel
          </button>
          <button type="submit" className={inkButton}>
            Save card
          </button>
        </div>
      </form>
    </dialog>
  );
}
