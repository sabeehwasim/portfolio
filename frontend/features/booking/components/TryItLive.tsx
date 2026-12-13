"use client";

import { useActionState } from "react";
import { type OpenState, openDemoAction } from "../actions";
import { BUSY_MESSAGE } from "../copy";
import type { OpenAction } from "./OpenDemoForm";

const IDLE: OpenState = { status: "idle" };

/**
 * The overview page's way into the demo, in the portfolio's look: makes the visitor's copy, or opens the one they
 * have, and lands on the first booking step. If the demo is busy, it says so under the button. Works before the
 * page's scripts load.
 */
export function TryItLive({ action = openDemoAction }: { action?: OpenAction }) {
  const [state, formAction, pending] = useActionState(action, IDLE);
  return (
    <form action={formAction}>
      <button
        type="submit"
        disabled={pending}
        className="rounded-md bg-action px-4 py-2.5 text-sm font-bold text-white disabled:cursor-progress disabled:opacity-70"
      >
        {pending ? "Opening…" : "Book a test appointment"}
      </button>
      <p aria-live="polite" className="mt-3 text-sm font-medium empty:mt-0">
        {state.status === "busy" ? BUSY_MESSAGE : null}
      </p>
    </form>
  );
}
