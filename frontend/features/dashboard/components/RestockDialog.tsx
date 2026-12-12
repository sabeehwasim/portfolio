"use client";

import { type FormEvent, startTransition, useActionState, useId, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { restockAction } from "../actions";
import type { ActionResult } from "../copies";
import { restockDefault } from "../metrics";
import { useReport } from "./Feedback";
import { inkButton, outlineButton } from "./styles";

type Product = { id: number; name: string; variant: string; stock: number; reorderPoint: number };

/**
 * "Restock", and the small form it opens for the units to add. The form starts afresh each time it opens, set
 * to enough units to bring stock to twice the reorder point. A refused change keeps the form open with the
 * reason and the number typed; anything else closes it and is announced.
 */
export function RestockDialog({ product, className = "" }: { product: Product; className?: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [opened, setOpened] = useState(0);
  const titleId = useId();

  function open() {
    // Mount the fresh form before the dialog opens, so the dialog puts focus in it rather than in the old one.
    flushSync(() => setOpened((count) => count + 1));
    dialog.current?.showModal();
  }
  const close = () => dialog.current?.close();

  return (
    <>
      <button type="button" aria-haspopup="dialog" onClick={open} className={`${outlineButton} ${className}`}>
        {/* The space stays outside the hidden span: some name calculations drop a span's leading space. */}
        Restock <span className="sr-only">{`${product.name}, ${product.variant}`}</span>
      </button>
      <dialog
        ref={dialog}
        aria-labelledby={titleId}
        className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-[14px] border border-dw-line bg-dw-surface text-dw-ink shadow-[0_12px_32px_rgb(17_20_24/0.18)] backdrop:bg-dw-ink/40"
      >
        <RestockForm key={opened} product={product} titleId={titleId} onClose={close} />
      </dialog>
    </>
  );
}

function RestockForm({ product, titleId, onClose }: { product: Product; titleId: string; onClose: () => void }) {
  const report = useReport();
  const unitsId = useId();
  const errorId = useId();
  const [result, formAction, pending] = useActionState<ActionResult | null, FormData>(async (previous, form) => {
    const next = await restockAction(previous, form);
    if (next.status !== "invalid") {
      onClose();
      report(next);
    }
    return next;
  }, null);
  const error = result?.status === "invalid" ? result.message : null;

  // Sent from the submit event: React empties an action form's fields once the action settles, refused or not.
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    startTransition(() => formAction(form));
  };

  return (
    <form onSubmit={submit} className="p-5">
      <h2 id={titleId} className="text-[17px] font-bold text-balance">
        {`Restock ${product.name}, ${product.variant}`}
      </h2>
      <p className="mt-1 text-[13px] text-dw-muted">
        {`${product.stock} in stock; the reorder point is ${product.reorderPoint}.`}
      </p>
      <input type="hidden" name="productId" value={product.id} />
      <label htmlFor={unitsId} className="mt-4 block font-semibold">
        Units to add
      </label>
      <input
        id={unitsId}
        name="units"
        type="number"
        inputMode="numeric"
        min={1}
        max={10_000}
        step={1}
        required
        defaultValue={restockDefault(product)}
        onFocus={(event) => event.currentTarget.select()}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        className="mt-1.5 w-full rounded-lg border border-dw-line bg-dw-surface px-3 py-2 text-base"
      />
      {error && (
        <p id={errorId} role="alert" className="mt-2 font-semibold text-dw-danger">
          {error}
        </p>
      )}
      <div className="mt-5 flex justify-end gap-2">
        <button type="button" onClick={onClose} className="rounded-lg px-4 py-2 font-semibold hover:bg-dw-page">
          Cancel
        </button>
        <button
          type="submit"
          disabled={pending}
          className={inkButton}
        >
          {pending ? "Restocking…" : "Restock"}
        </button>
      </div>
    </form>
  );
}
