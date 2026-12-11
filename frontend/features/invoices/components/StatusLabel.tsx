import { STATUS_LABEL } from "../copy";
import type { InvoiceStatus } from "../types";

// The word carries the status; the colour and the icon repeat it. Every colour is AA on white.
const TONE: Record<InvoiceStatus, string> = {
  read: "text-dw-ok",
  check: "text-dw-danger",
  partly_read: "text-dw-muted",
  not_read: "text-dw-ink",
};

export function StatusLabel({ status }: { status: InvoiceStatus }) {
  return (
    <span className={`inline-flex items-center gap-1.5 font-semibold whitespace-nowrap ${TONE[status]}`}>
      <StatusIcon status={status} />
      {STATUS_LABEL[status]}
    </span>
  );
}

function StatusIcon({ status }: { status: InvoiceStatus }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 16 16"
      className="size-4 shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {status === "read" && <path d="M3.25 8.5 6.5 11.75l6.25-7.5" />}
      {status === "check" && (
        <>
          <path d="M8 2.25 14.25 13.25H1.75Z" />
          <path d="M8 6.5v3" />
          <circle cx="8" cy="11.4" r="0.6" fill="currentColor" stroke="none" />
        </>
      )}
      {status === "partly_read" && (
        <>
          <circle cx="8" cy="8" r="5.75" />
          <path d="M8 2.25a5.75 5.75 0 0 0 0 11.5Z" fill="currentColor" stroke="none" />
        </>
      )}
      {status === "not_read" && <path d="m4.5 4.5 7 7m0-7-7 7" />}
    </svg>
  );
}
