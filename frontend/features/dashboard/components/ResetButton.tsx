"use client";

import { useActionState } from "react";
import { type OpenState, resetDemoAction } from "../actions";
import { BUSY_MESSAGE } from "../copy";
import { useFeedback } from "./Feedback";
import { outlineButton } from "./styles";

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
      <button type="submit" disabled={pending} className={outlineButton}>
        {pending ? "Resetting…" : "Reset demo data"}
      </button>
    </form>
  );
}
