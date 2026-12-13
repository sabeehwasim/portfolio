import Link from "next/link";
import type { EmailSummary, EmailView as Email } from "../queries/emails";
import { EmailList } from "./EmailList";
import { EmailView } from "./EmailView";
import { panel, textLink } from "./styles";

export const EMAILS_NOTE = "A live system sends these by email. This demo shows them here instead.";

/**
 * Sent emails. On desktop the list sits beside an email (the newest, until one is chosen); on phones the list and a
 * chosen email are separate pages.
 */
export function EmailsView({
  emails,
  email,
  chosen,
}: {
  emails: EmailSummary[];
  email: Email | null;
  /** The address names an email: on phones, show it instead of the list. */
  chosen: boolean;
}) {
  return (
    <div>
      <h1 className="text-[30px] leading-tight font-extrabold tracking-[-0.02em]">Sent emails</h1>
      <p className="mt-2 text-fl-muted">{EMAILS_NOTE}</p>
      <div className="mt-6 grid gap-5 lg:grid-cols-[360px_minmax(0,1fr)]">
        <div className={chosen ? "hidden lg:block" : ""}>
          <EmailList emails={emails} selectedId={chosen ? (email?.id ?? null) : null} />
        </div>
        {(email || chosen) && (
          <div className={chosen ? "min-w-0" : "hidden min-w-0 lg:block"}>
            {chosen && (
              <Link href="/booking/demo/emails" className={`mb-4 inline-block lg:hidden ${textLink}`}>
                Back to all emails
              </Link>
            )}
            {email ? (
              <EmailView email={email} />
            ) : (
              <p className={`${panel} p-5`}>{"We couldn't find that email in your demo copy."}</p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
