"use client";

import { createContext, type ReactNode, useActionState, useContext, useMemo, useState } from "react";
import { useFormStatus } from "react-dom";
import { bulkStatusAction } from "../actions";
import type { ActionResult } from "../copies";
import { STATUS_LABELS } from "../copy";
import { useReport } from "./Feedback";
import { outlineButton } from "./styles";

type Selection = {
  /** The orders on this page, in order. */
  ids: readonly number[];
  /** The ticked ones among them. */
  selected: readonly number[];
  toggle(id: number, on: boolean): void;
  setAll(on: boolean): void;
  clear(): void;
};

const SelectionContext = createContext<Selection | null>(null);

function useSelection(): Selection {
  const selection = useContext(SelectionContext);
  if (!selection) throw new Error("useSelection needs a SelectionProvider above it");
  return selection;
}

/**
 * The ticked orders on one page of the list. The page keys it by its search string, so a new page, filter or
 * sort starts with nothing ticked. An order that leaves the page, as after a status change, leaves the selection.
 */
export function SelectionProvider({ ids, children }: { ids: number[]; children: ReactNode }) {
  const [ticked, setTicked] = useState<ReadonlySet<number>>(() => new Set());

  const selection = useMemo<Selection>(
    () => ({
      ids,
      selected: ids.filter((id) => ticked.has(id)),
      toggle: (id, on) =>
        setTicked((current) => {
          const next = new Set(current);
          if (on) next.add(id);
          else next.delete(id);
          return next;
        }),
      setAll: (on) => setTicked(new Set(on ? ids : [])),
      clear: () => setTicked(new Set()),
    }),
    [ids, ticked],
  );
  return <SelectionContext value={selection}>{children}</SelectionContext>;
}

const box = "size-4 cursor-pointer accent-dw-ink";

/** Ticks or clears every order on the page. Half-ticked while only some are. */
export function SelectAllBox() {
  const { ids, selected, setAll } = useSelection();
  const all = ids.length > 0 && selected.length === ids.length;
  return (
    <input
      type="checkbox"
      aria-label="Select all orders on this page"
      checked={all}
      ref={(element) => {
        if (element) element.indeterminate = selected.length > 0 && !all;
      }}
      onChange={(event) => setAll(event.target.checked)}
      className={box}
    />
  );
}

export function SelectBox({ id, number }: { id: number; number: number }) {
  const { selected, toggle } = useSelection();
  return (
    <input
      type="checkbox"
      aria-label={`Select order #${number}`}
      checked={selected.includes(id)}
      onChange={(event) => toggle(id, event.target.checked)}
      className={box}
    />
  );
}

/**
 * Shown while orders are ticked: how many, and buttons to mark them all packed or shipped. The selection clears
 * once the change is made; a refused change keeps it, so the visitor can try again.
 */
export function SelectionBar({
  action = bulkStatusAction,
}: {
  action?: (previous: ActionResult | null, form: FormData) => Promise<ActionResult>;
}) {
  const { selected, clear } = useSelection();
  const report = useReport();
  const [, formAction] = useActionState<ActionResult | null, FormData>(async (previous, form) => {
    const result = await action(previous, form);
    report(result);
    if (result.status === "ok") clear();
    return result;
  }, null);

  if (selected.length === 0) return null;
  return (
    <form action={formAction} className="flex flex-wrap items-center gap-2 sm:ml-auto">
      {selected.map((id) => (
        <input key={id} type="hidden" name="orderId" value={id} />
      ))}
      <p className="mr-1 font-semibold">{`${selected.length} selected`}</p>
      <BulkButton status="packed" />
      <BulkButton status="shipped" />
    </form>
  );
}

function BulkButton({ status }: { status: "packed" | "shipped" }) {
  const { pending, data } = useFormStatus();
  const working = pending && data?.get("status") === status;
  return (
    <button type="submit" name="status" value={status} disabled={pending} className={outlineButton}>
      {working ? "Marking…" : `Mark ${STATUS_LABELS[status].toLowerCase()}`}
    </button>
  );
}
