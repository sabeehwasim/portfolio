"use client";

import { type ReactNode, useId, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { inkButton } from "@/features/dashboard/components/styles";
import { BOARD_LIMITS } from "../board";

const OPENER =
  "flex w-full items-center gap-1.5 rounded-lg px-2 py-2 text-left font-semibold text-dw-muted enabled:hover:bg-dw-surface enabled:hover:text-dw-ink disabled:cursor-not-allowed";

function PlusIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 16 16" className="size-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
      <path d="M8 3.5v9M3.5 8h9" />
    </svg>
  );
}

/**
 * A button that opens a one-line form. Enter adds and keeps the form open, empty, for the next one; Escape or
 * Cancel closes it and puts focus back on the button. `onAdd` may answer with a note to show under the field, such as
 * a card the filters hide; typing again clears it. When the board is full the button is unavailable, with the
 * reason shown under it. In a column the form stacks under the button's place; in the toolbar it sits in a row,
 * labelled like the filters beside it.
 */
function Adder({
  opener,
  openerClassName = OPENER,
  inToolbar = false,
  disabled = false,
  label,
  maxLength,
  submitLabel,
  fullReason,
  onAdd,
  dataAttributes,
}: {
  opener: ReactNode;
  openerClassName?: string;
  inToolbar?: boolean;
  disabled?: boolean;
  label: string;
  maxLength: number;
  submitLabel: string;
  fullReason: string | null;
  onAdd: (title: string) => boolean | string;
  dataAttributes?: Record<string, string>;
}) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const inputId = useId();
  const reasonId = useId();

  function close() {
    flushSync(() => {
      setOpen(false);
      setValue("");
      setNote(null);
    });
    button.current?.focus();
  }

  if (fullReason !== null) {
    return (
      <div>
        <button type="button" disabled aria-describedby={reasonId} className={openerClassName} {...dataAttributes}>
          {opener}
        </button>
        <p id={reasonId} className={`text-[12px] text-dw-muted ${inToolbar ? "mt-1" : "px-2 pb-1"}`}>
          {fullReason}
        </p>
      </div>
    );
  }

  if (!open || disabled) {
    return (
      <button
        ref={button}
        type="button"
        disabled={disabled}
        onClick={() => setOpen(true)}
        className={openerClassName}
        {...dataAttributes}
      >
        {opener}
      </button>
    );
  }

  const buttons = (
    <div className={`flex items-center gap-1 ${inToolbar ? "" : "mt-2"}`}>
      <button type="submit" className={`${inkButton} py-1.5`}>
        {submitLabel}
      </button>
      <button
        type="button"
        onClick={close}
        className={`rounded-lg px-3 py-1.5 font-semibold ${inToolbar ? "hover:bg-dw-line/60" : "hover:bg-dw-surface"}`}
      >
        Cancel
      </button>
    </div>
  );

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        const added = onAdd(value);
        if (added) {
          setValue("");
          setNote(typeof added === "string" ? added : null);
        }
        input.current?.focus();
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          close();
        }
      }}
    >
      <label htmlFor={inputId} className={inToolbar ? "block text-[13px] font-semibold" : "sr-only"}>
        {label}
      </label>
      <div className={inToolbar ? "mt-1 flex flex-wrap items-center gap-2" : ""}>
        <input
          ref={input}
          id={inputId}
          autoFocus
          autoComplete="off"
          value={value}
          maxLength={maxLength}
          onChange={(event) => {
            setValue(event.target.value);
            setNote(null);
          }}
          className={`rounded-lg border border-dw-line bg-dw-surface px-3 text-base sm:text-[14px] ${inToolbar ? "h-9 w-48" : "w-full py-2 shadow-[0_1px_2px_rgb(17_20_24/0.06)]"}`}
        />
        {buttons}
      </div>
      {/* Always in the page, so screen readers hear a note as it arrives; it takes no room while empty. */}
      <p role="status" className={`text-[12px] text-dw-muted empty:p-0 ${inToolbar ? "pt-1" : "px-2 pt-1.5"}`}>
        {note}
      </p>
    </form>
  );
}

/** "Add a card" at the foot of a column. */
export function AddCard({
  columnId,
  full,
  onAdd,
}: {
  columnId: string;
  full: boolean;
  onAdd: (title: string) => boolean | string;
}) {
  return (
    <Adder
      opener={
        <>
          <PlusIcon />
          Add a card
        </>
      }
      label="Card title"
      maxLength={BOARD_LIMITS.title}
      submitLabel="Add card"
      fullReason={full ? `The board holds up to ${BOARD_LIMITS.cards} cards.` : null}
      onAdd={onAdd}
      dataAttributes={{ "data-add-card": columnId }}
    />
  );
}

/** "Add a column", in the toolbar over the board; the new column goes after the last one. */
export function AddColumn({
  full,
  disabled,
  className,
  onAdd,
}: {
  full: boolean;
  disabled: boolean;
  className: string;
  onAdd: (title: string) => boolean;
}) {
  return (
    <Adder
      opener={
        <>
          <PlusIcon />
          Add a column
        </>
      }
      openerClassName={`${className} inline-flex items-center gap-1.5`}
      inToolbar
      disabled={disabled}
      label="Column name"
      maxLength={BOARD_LIMITS.columnTitle}
      submitLabel="Add column"
      fullReason={full ? `The board holds up to ${BOARD_LIMITS.columns} columns.` : null}
      onAdd={onAdd}
      dataAttributes={{ "data-add-column": "" }}
    />
  );
}
