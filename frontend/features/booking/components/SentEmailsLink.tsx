import Link from "next/link";

/**
 * The link to the emails the demo "sent". The count is of emails the visitor's own actions sent in this copy, and
 * shows only above zero. On phones the words hide but stay the link's name.
 */
export function SentEmailsLink({ fresh, current }: { fresh: number; current: boolean }) {
  return (
    <Link
      href="/booking/demo/emails"
      aria-current={current ? "page" : undefined}
      className={`flex h-9 shrink-0 items-center gap-2 rounded-lg px-2.5 text-[13px] hover:bg-fl-page ${
        current ? "font-bold text-fl-ink underline decoration-2 underline-offset-[6px]" : "font-semibold text-fl-ink"
      }`}
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 16 16"
        className="size-4 shrink-0"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      >
        <rect x="1.75" y="3.25" width="12.5" height="9.5" rx="1.5" />
        <path d="m2.25 4 5.75 4.5L13.75 4" />
      </svg>
      <span className="sr-only sm:not-sr-only">Sent emails</span>
      {fresh > 0 && (
        <span className="grid h-5 min-w-5 place-items-center rounded-full bg-fl-fern px-1.5 text-[11px] font-bold text-white">
          <span aria-hidden="true">{fresh}</span>
          <span className="sr-only">, {fresh} new</span>
        </span>
      )}
    </Link>
  );
}
