"use client";

import { useId, useLayoutEffect, useRef } from "react";

/**
 * A question before something that loses work, such as resetting the board. Cancel comes first, so it takes focus
 * when the dialog opens.
 */
export function ConfirmDialog({
  title,
  body,
  confirmLabel,
  onConfirm,
  onClose,
}: {
  title: string;
  body: string;
  confirmLabel: string;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const headingId = useId();
  const bodyId = useId();

  useLayoutEffect(() => {
    dialog.current?.showModal();
  }, []);

  return (
    <dialog
      ref={dialog}
      aria-labelledby={headingId}
      aria-describedby={bodyId}
      onClose={onClose}
      className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-[14px] border border-dw-line bg-dw-surface p-5 text-dw-ink shadow-[0_12px_32px_rgb(17_20_24/0.18)] backdrop:bg-dw-ink/40"
    >
      <h2 id={headingId} className="text-[17px] font-bold text-balance">
        {title}
      </h2>
      <p id={bodyId} className="mt-1 text-dw-muted">
        {body}
      </p>
      <div className="mt-5 flex justify-end gap-2">
        <button
          type="button"
          onClick={() => dialog.current?.close()}
          className="rounded-lg px-4 py-2 font-semibold hover:bg-dw-page"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={() => {
            onConfirm();
            dialog.current?.close();
          }}
          className="rounded-lg bg-dw-danger px-4 py-2 font-semibold whitespace-nowrap text-white hover:bg-dw-danger/90"
        >
          {confirmLabel}
        </button>
      </div>
    </dialog>
  );
}
