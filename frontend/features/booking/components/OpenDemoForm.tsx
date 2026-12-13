"use client";

import { type ReactNode, useActionState } from "react";
import { type OpenState, openDemoAction } from "../actions";
import { BUSY_MESSAGE } from "../copy";
import { fernButton } from "./styles";

/** The start, expired and reset forms' action: `openDemoAction` in the app, a stand-in in tests. */
export type OpenAction = (previous: OpenState, form: FormData) => Promise<OpenState>;

const IDLE: OpenState = { status: "idle" };

/**
 * One button that opens the visitor's copy, making one if needed, then shows the first booking step. If the demo is
 * busy, the form says so under the button. Works before the page has finished loading its scripts.
 */
export function OpenDemoForm({
  action = openDemoAction,
  label,
  pendingLabel,
  className,
  onSubmit,
}: {
  action?: OpenAction;
  label: string;
  pendingLabel: string;
  className?: string;
  /** Runs in the browser as the form is sent, before the action. */
  onSubmit?: () => void;
}) {
  const [state, formAction, pending] = useActionState(action, IDLE);
  return (
    <form action={formAction} onSubmit={onSubmit} className={className}>
      <button type="submit" disabled={pending} className={fernButton}>
        {pending ? pendingLabel : label}
      </button>
      <p aria-live="polite" className="mt-3 font-medium empty:mt-0">
        {state.status === "busy" ? BUSY_MESSAGE : null}
      </p>
    </form>
  );
}

/** The single card `/booking/demo` shows when there is no copy to open. */
export function DoorCard({ title, text, children }: { title: string; text: string; children: ReactNode }) {
  return (
    <section className="mx-auto mt-4 max-w-xl rounded-2xl border border-fl-line bg-fl-surface p-6 sm:mt-12 sm:p-8">
      <h1 className="text-[28px] leading-tight font-extrabold tracking-[-0.02em] text-balance sm:text-[34px]">{title}</h1>
      <p className="mt-3 text-[15px] text-fl-muted">{text}</p>
      {children}
    </section>
  );
}
