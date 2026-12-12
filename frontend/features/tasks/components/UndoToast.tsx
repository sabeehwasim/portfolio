"use client";

import { useEffect, useState } from "react";
import type { Undo } from "../use-board";

/** How long a deletion can be taken back. */
const UNDO_MS = 8000;

function Toast({ undo, onUndo, onDismiss }: { undo: Undo; onUndo: () => void; onDismiss: () => void }) {
  // The clock stops while the pointer or focus is on the toast, so nobody loses it while reaching for Undo.
  const [held, setHeld] = useState(false);

  useEffect(() => {
    if (held) return;
    const timer = setTimeout(onDismiss, UNDO_MS);
    return () => clearTimeout(timer);
  }, [held, onDismiss]);

  return (
    <div
      onPointerEnter={() => setHeld(true)}
      onPointerLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setHeld(false);
      }}
      className="pointer-events-auto flex max-w-full items-center gap-4 rounded-xl bg-dw-ink py-2.5 pr-2.5 pl-4 text-[14px] text-white shadow-[0_12px_32px_rgb(17_20_24/0.28)]"
    >
      <p className="min-w-0 [overflow-wrap:anywhere]">{undo.message}</p>
      {undo.deleted && (
        <button
          type="button"
          onClick={onUndo}
          className="shrink-0 rounded-lg px-3 py-1.5 font-bold text-dw-mark hover:bg-white/10 focus-visible:outline-dw-mark"
        >
          Undo
        </button>
      )}
    </div>
  );
}

/**
 * "Deleted ‘…’. Undo" after a card or a column is deleted, for eight seconds. The region is always in the page,
 * so screen readers hear each new message.
 */
export function UndoToast({
  undo,
  onUndo,
  onDismiss,
}: {
  undo: Undo | null;
  onUndo: () => void;
  onDismiss: () => void;
}) {
  return (
    <div role="status" className="pointer-events-none fixed inset-x-0 bottom-5 z-30 flex justify-center px-4">
      {undo && <Toast key={undo.id} undo={undo} onUndo={onUndo} onDismiss={onDismiss} />}
    </div>
  );
}
