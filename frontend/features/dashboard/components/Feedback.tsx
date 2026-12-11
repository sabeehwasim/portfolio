"use client";

import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ActionResult } from "../copies";
import { BUSY_MESSAGE, EXPIRED_TEXT, EXPIRED_TITLE } from "../copy";
import { OpenDemoForm } from "./OpenDemoForm";

type Feedback = {
  /** Shows a short confirmation, which screen readers also read out. */
  announce(message: string): void;
  /** The copy has gone mid-visit: replaces any confirmation with a way to start a new copy. */
  expire(): void;
};
type Shown = { message: { text: string; id: number } | null; expired: boolean };

const FeedbackContext = createContext<Feedback | null>(null);
const ShownContext = createContext<Shown>({ message: null, expired: false });

/** How long a confirmation stays on screen. */
const MESSAGE_MS = 6000;

export function FeedbackProvider({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState<Shown["message"]>(null);
  const [expired, setExpired] = useState(false);

  // A new id each time, so the same words twice in a row are read out twice.
  const announce = useCallback((text: string) => setMessage((shown) => ({ text, id: (shown?.id ?? 0) + 1 })), []);
  const expire = useCallback(() => {
    setMessage(null);
    setExpired(true);
  }, []);

  useEffect(() => {
    if (!message) return;
    const timer = window.setTimeout(() => setMessage(null), MESSAGE_MS);
    return () => window.clearTimeout(timer);
  }, [message]);

  const feedback = useMemo(() => ({ announce, expire }), [announce, expire]);
  const shown = useMemo(() => ({ message, expired }), [message, expired]);
  return (
    <FeedbackContext value={feedback}>
      <ShownContext value={shown}>{children}</ShownContext>
    </FeedbackContext>
  );
}

export function useFeedback(): Feedback {
  const feedback = useContext(FeedbackContext);
  if (!feedback) throw new Error("useFeedback needs a FeedbackProvider above it");
  return feedback;
}

/** Shows what a change did: its own message, the busy message, or the expired notice. */
export function useReport(): (result: ActionResult) => void {
  const { announce, expire } = useFeedback();
  return useCallback(
    (result: ActionResult) => {
      if (result.status === "expired") expire();
      else announce(result.status === "busy" ? BUSY_MESSAGE : result.message);
    },
    [announce, expire],
  );
}

/**
 * Where confirmations and the expired notice appear, pinned to the bottom of the window. The status region is
 * always in the page, so screen readers notice when words arrive in it.
 */
export function FeedbackRegion() {
  const { message, expired } = useContext(ShownContext);
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-50 flex flex-col items-center gap-3 p-4">
      {expired && (
        <div
          role="alert"
          className="pointer-events-auto w-full max-w-md rounded-[14px] border border-dw-line bg-dw-surface p-5 shadow-[0_12px_32px_rgb(17_20_24/0.18)]"
        >
          <h2 className="text-[17px] font-bold">{EXPIRED_TITLE}</h2>
          <p className="mt-1 text-dw-muted">{EXPIRED_TEXT}</p>
          <OpenDemoForm label="Start a new copy" pendingLabel="Starting…" className="mt-4" />
        </div>
      )}
      <div role="status">
        {message && (
          <p
            key={message.id}
            className="rounded-lg bg-dw-ink px-4 py-2.5 font-semibold text-white shadow-[0_8px_24px_rgb(17_20_24/0.2)]"
          >
            {message.text}
          </p>
        )}
      </div>
    </div>
  );
}
