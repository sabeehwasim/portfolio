"use client";

import {
  type FormEvent,
  type KeyboardEvent,
  startTransition,
  useActionState,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { updateProductAction } from "../actions";
import type { ActionResult } from "../copies";
import { useReport } from "./Feedback";

const LABELS = { stock: "Stock", reorderPoint: "Reorder point" } as const;

/**
 * A product's stock or reorder point, with a button that turns it into a field. Enter (or "Set") saves it and
 * Escape (or "Cancel") leaves it as it was; either way focus goes back to the button. A refused change keeps the
 * field open with what was typed, and the reason is announced. The form is sent from its submit event rather than
 * its action, because React empties an action form's fields once the action settles, refused or not.
 */
export function InlineNumber({
  productId,
  field,
  value,
  name,
  variant,
  action = updateProductAction,
}: {
  productId: number;
  field: "stock" | "reorderPoint";
  value: number;
  name: string;
  variant: string;
  action?: (previous: ActionResult | null, form: FormData) => Promise<ActionResult>;
}) {
  const [editing, setEditing] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const backToButton = useRef(false);
  const report = useReport();
  const [, formAction, pending] = useActionState<ActionResult | null, FormData>(async (previous, form) => {
    const result = await action(previous, form);
    report(result);
    // A state change after an await needs its own transition, so the field closes as the new number arrives.
    if (result.status === "ok") startTransition(close);
    return result;
  }, null);

  function close() {
    backToButton.current = true;
    setEditing(false);
  }

  useLayoutEffect(() => {
    if (editing) {
      input.current?.focus();
    } else if (backToButton.current) {
      backToButton.current = false;
      button.current?.focus();
    }
  }, [editing]);

  const label = `${LABELS[field]} for ${name}, ${variant}`;

  if (!editing) {
    return (
      <span className="inline-flex items-center gap-1">
        <span className="tabular-nums">{value}</span>
        <button
          ref={button}
          type="button"
          aria-label={`Edit ${label.charAt(0).toLowerCase()}${label.slice(1)}`}
          onClick={() => setEditing(true)}
          className="grid size-7 place-items-center rounded-md text-dw-muted hover:bg-dw-page hover:text-dw-ink"
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="size-3.5"
          >
            <path d="M10.8 2.7a1.7 1.7 0 0 1 2.5 2.5l-7.6 7.6-3.2.8.8-3.2z" />
          </svg>
        </button>
      </span>
    );
  }

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    startTransition(() => formAction(form));
  };

  const cancelOnEscape = (event: KeyboardEvent) => {
    if (event.key !== "Escape") return;
    event.preventDefault();
    close();
  };

  return (
    <form onSubmit={submit} onKeyDown={cancelOnEscape} className="inline-flex items-center gap-1.5">
      <input type="hidden" name="productId" value={productId} />
      <input type="hidden" name="field" value={field} />
      <input
        ref={input}
        name="value"
        type="number"
        inputMode="numeric"
        min={0}
        max={100_000}
        step={1}
        required
        defaultValue={value}
        aria-label={label}
        onFocus={(event) => event.currentTarget.select()}
        className="w-[76px] rounded-md border border-dw-ink bg-dw-surface px-2 py-1 text-right text-base tabular-nums md:text-[13px]"
      />
      <button
        type="submit"
        disabled={pending}
        className="rounded-md bg-dw-ink px-2.5 py-1 text-xs font-bold text-white enabled:hover:bg-dw-ink/85 disabled:cursor-progress disabled:opacity-60"
      >
        {pending ? "Setting…" : "Set"}
      </button>
      <button type="button" onClick={close} className="rounded-md px-2 py-1 text-xs font-semibold hover:bg-dw-page">
        Cancel
      </button>
    </form>
  );
}
