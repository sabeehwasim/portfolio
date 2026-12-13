"use client";

import { useActionState, useRef } from "react";
import type { ActionResult } from "../copies";
import { useReport } from "./Feedback";
import { dangerButton, outlineButton } from "./styles";

/**
 * "Cancel booking", which asks first. Cancelling a customer's booking takes them to its page, which then says it is
 * cancelled; the staff side stays and announces it. A refusal (it started meanwhile) is announced too.
 */
export function CancelDialog({
  action,
  bookingRef,
  question,
  detail,
  triggerLabel = "Cancel booking",
}: {
  action: (previous: ActionResult | null, form: FormData) => Promise<ActionResult>;
  bookingRef: string;
  question: string;
  detail: string;
  triggerLabel?: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const report = useReport();
  const [, formAction, pending] = useActionState<ActionResult | null, FormData>(async (previous, form) => {
    const result = await action(previous, form);
    dialog.current?.close();
    report(result);
    return result;
  }, null);
  return (
    <>
      <button type="button" onClick={() => dialog.current?.showModal()} className={outlineButton}>
        {triggerLabel}
      </button>
      <dialog
        ref={dialog}
        aria-labelledby={`cancel-${bookingRef}`}
        className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-fl-line bg-fl-surface p-6 text-fl-ink backdrop:bg-fl-ink/40"
      >
        <h2 id={`cancel-${bookingRef}`} className="text-[19px] leading-snug font-bold">
          {question}
        </h2>
        <p className="mt-2 text-fl-muted">{detail}</p>
        <form action={formAction} className="mt-6 flex flex-wrap justify-end gap-3">
          <input type="hidden" name="ref" value={bookingRef} />
          <button type="button" onClick={() => dialog.current?.close()} className={outlineButton}>
            Keep it
          </button>
          <button type="submit" disabled={pending} className={dangerButton}>
            {pending ? "Cancelling…" : "Yes, cancel it"}
          </button>
        </form>
      </dialog>
    </>
  );
}
