"use client";

import { useRef } from "react";
import { resetDemoAction } from "../actions";
import { forgetDetails } from "./ForgetDetails";
import { OpenDemoForm } from "./OpenDemoForm";
import { outlineButton } from "./styles";

/** "Reset demo data": asks first, then swaps the visitor's copy for a fresh one and goes back to the start. */
export function ResetButton() {
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button type="button" onClick={() => dialog.current?.showModal()} className={outlineButton}>
        Reset demo data
      </button>
      <dialog
        ref={dialog}
        aria-labelledby="reset-heading"
        className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-fl-line bg-fl-surface p-6 text-fl-ink backdrop:bg-fl-ink/40"
      >
        <h2 id="reset-heading" className="text-[19px] leading-snug font-bold">
          Reset the demo data?
        </h2>
        <p className="mt-2 text-fl-muted">
          Your bookings and changes in this copy go, and you get a fresh copy of the sample studio.
        </p>
        <div className="mt-6 flex flex-wrap items-start justify-end gap-3">
          <button type="button" onClick={() => dialog.current?.close()} className={outlineButton}>
            Keep my copy
          </button>
          <OpenDemoForm action={resetDemoAction} onSubmit={forgetDetails} label="Reset" pendingLabel="Resetting…" />
        </div>
      </dialog>
    </>
  );
}
