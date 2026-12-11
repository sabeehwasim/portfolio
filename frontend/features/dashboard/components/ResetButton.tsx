"use client";

import { useActionState } from "react";
import { type OpenState, resetDemoAction } from "../actions";
import { BUSY_MESSAGE } from "../copy";
import { useFeedback } from "./Feedback";

const IDLE: OpenState = { status: "idle" };

/** Swaps the visitor's copy for a fresh one. Success shows Today again; a busy demo says so in the status. */
export function ResetButton() {
  const { announce } = useFeedback();
  const [, formAction, pending] = useActionState(async () => {
    const next = await resetDemoAction();
    if (next.status === "busy") announce(BUSY_MESSAGE);
    return next;
  }, IDLE);
  return (
    <form action={formAction}>
      <button
        type="submit"
        disabled={pending}
        className="rounded-lg border-[1.5px] border-dw-ink px-3 py-1.5 text-xs font-bold whitespace-nowrap enabled:hover:bg-dw-ink enabled:hover:text-white disabled:cursor-progress disabled:opacity-60"
      >
        {pending ? "Resetting…" : "Reset demo data"}
      </button>
    </form>
  );
}
