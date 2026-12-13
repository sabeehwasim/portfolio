import Link from "next/link";
import type { EmailSummary } from "../queries/emails";
import { formatShortDay, formatTime, studioDate } from "../time";
import { panel } from "./styles";

/** The emails, newest first: subject, recipient, when, and "New" on the ones the visitor's own actions sent. */
export function EmailList({ emails, selectedId }: { emails: EmailSummary[]; selectedId: number | null }) {
  if (emails.length === 0) {
    return (
      <p className={`${panel} p-5 text-fl-muted`}>
        No emails yet. Book, change or cancel an appointment and its email appears here.
      </p>
    );
  }
  return (
    <ul aria-label="Emails" className={`${panel} divide-y divide-fl-line overflow-hidden`}>
      {emails.map((email) => {
        const current = email.id === selectedId;
        return (
          <li key={email.id}>
            <Link
              href={`/booking/demo/emails/${email.id}`}
              aria-current={current ? "page" : undefined}
              className={`block border-l-[3px] px-4 py-3 ${
                current ? "border-fl-fern bg-fl-fern-soft" : "border-transparent hover:bg-fl-page"
              }`}
            >
              <span className="flex items-start justify-between gap-3">
                <span className="font-bold">{email.subject}</span>
                {email.fresh && (
                  <span className="shrink-0 rounded-full bg-fl-fern px-2 py-0.5 text-[12px] font-bold text-white">New</span>
                )}
              </span>
              <span className="mt-0.5 block truncate text-[14px] text-fl-muted">To {email.toName}</span>
              <span className="block text-[13px] text-fl-muted">
                {formatShortDay(studioDate(email.sentAt))} at {formatTime(email.sentAt)}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
