"use client";

import { type ReactNode, useActionState } from "react";
import { type OpenState, openDemoAction } from "../actions";
import { BUSY_MESSAGE } from "../copy";

/** The start, expired and reset forms' action: `openDemoAction` in the app, a stand-in in tests. */
export type OpenAction = (previous: OpenState, form: FormData) => Promise<OpenState>;

const IDLE: OpenState = { status: "idle" };

/**
 * One button that opens the visitor's copy, making one if needed. On success the action moves to Today; if the
 * demo is busy, the form says so under the button. Works before the page has finished loading its scripts.
 */
export function OpenDemoForm({
  action = openDemoAction,
  label,
  pendingLabel,
  className,
}: {
  action?: OpenAction;
  label: string;
  pendingLabel: string;
  className?: string;
}) {
  const [state, formAction, pending] = useActionState(action, IDLE);
  return (
    <form action={formAction} className={className}>
      <button
        type="submit"
        disabled={pending}
        className="rounded-lg bg-dw-ink px-[18px] py-2.5 font-semibold text-white enabled:hover:bg-dw-ink/85 disabled:cursor-progress disabled:opacity-70"
      >
        {pending ? pendingLabel : label}
      </button>
      <p aria-live="polite" className="mt-3 font-medium empty:mt-0">
        {state.status === "busy" ? BUSY_MESSAGE : null}
      </p>
    </form>
  );
}

/** The single card `/dashboard/demo` shows when there is no copy to open yet. */
export function DoorCard({ title, text, children }: { title: string; text: string; children: ReactNode }) {
  return (
    <section className="mx-auto mt-4 max-w-xl rounded-[14px] border border-dw-line bg-dw-surface p-6 sm:mt-12 sm:p-8">
      <h1 className="text-[28px] leading-tight font-extrabold tracking-[-0.025em] text-balance sm:text-[34px]">
        {title}
      </h1>
      <p className="mt-3 text-[15px] text-dw-muted">{text}</p>
      {children}
    </section>
  );
}
