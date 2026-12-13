import Link from "next/link";
import { FernlowMark } from "@/components/demo/FernlowMark";
import { formatPrice } from "../price";
import type { EmailView as Email } from "../queries/emails";
import { formatDuration, formatLongDate, formatShortDay, formatTime, formatTimeRange, studioDate } from "../time";
import { fernButton, outlineButton, panel } from "./styles";

export const FROM = "Fernlow Hair Studio <bookings@fernlow.example>";
export const EMAIL_DEMO_NOTE = "This is a demo email from a made-up studio. It was shown here, not sent.";

const MINUTE_MS = 60_000;

/** "Wednesday, December 16, 2:30 to 3:30 PM", by the studio's clock. */
function when(startsAt: string, endsAt: string): string {
  const start = new Date(startsAt);
  return `${formatLongDate(studioDate(start))}, ${formatTimeRange(start, new Date(endsAt))}`;
}

function lead(email: Email): string {
  if (email.kind === "confirmed") return "Your booking is confirmed. We look forward to seeing you.";
  if (email.kind === "changed") return "Your booking has a new time. Here are the details.";
  if (email.details.by === "studio") {
    return "We're sorry: we've had to cancel your booking. You're welcome to book another time that suits you.";
  }
  return "Your booking is cancelled, as you asked.";
}

/**
 * One email as the customer would get it: who it's from and to, then a simple branded email with what happened, the
 * booking's details (a changed booking shows its old time struck through) and its buttons. It shows what was true
 * when it was sent.
 */
export function EmailView({ email }: { email: Email }) {
  const d = email.details;
  const minutes = (new Date(d.endsAt).getTime() - new Date(d.startsAt).getTime()) / MINUTE_MS;
  const cancelled = email.kind === "cancelled";
  const header: [string, string][] = [
    ["From", FROM],
    ["To", `${email.toName} <${email.toEmail}>`],
    ["Sent", `${formatShortDay(studioDate(email.sentAt))} at ${formatTime(email.sentAt)}`],
  ];
  return (
    <article aria-labelledby={`email-${email.id}`} className={`${panel} overflow-hidden`}>
      <div className="border-b border-fl-line p-5 sm:px-6">
        <h2 id={`email-${email.id}`} className="text-[19px] leading-snug font-bold">
          {email.subject}
        </h2>
        <dl className="mt-3 grid grid-cols-[max-content_minmax(0,1fr)] gap-x-3 gap-y-1 text-[14px]">
          {header.map(([label, value]) => (
            <div key={label} className="contents">
              <dt className="text-fl-muted">{label}</dt>
              <dd className="break-words">{value}</dd>
            </div>
          ))}
        </dl>
      </div>
      <div className="bg-fl-page p-3 sm:p-8">
        <div className="mx-auto max-w-[520px] rounded-xl border border-fl-line bg-white p-5 sm:p-7">
          <p className="flex items-center gap-2 text-[17px] font-bold">
            <FernlowMark />
            Fernlow
          </p>
          <p className="mt-6">Hi {d.firstName},</p>
          <p className="mt-2">{lead(email)}</p>
          <dl className={`mt-5 grid gap-3 rounded-lg bg-fl-page p-4 text-[14px] sm:grid-cols-2 ${cancelled ? "text-fl-muted" : ""}`}>
            <Detail label="Service" value={d.service} />
            <Detail label="Stylist" value={d.stylist} />
            <div className="sm:col-span-2">
              <dt className="text-[12px] font-semibold text-fl-muted">Date and time</dt>
              <dd className="font-semibold">
                {d.previous && (
                  <span className="block font-normal text-fl-muted">
                    <span className="sr-only">Was </span>
                    <del>{when(d.previous.startsAt, d.previous.endsAt)}</del>
                  </span>
                )}
                {d.previous && <span className="sr-only">Now </span>}
                <span>{when(d.startsAt, d.endsAt)}</span>
              </dd>
            </div>
            <Detail label="Length" value={formatDuration(minutes)} />
            <Detail label="Price" value={formatPrice(d.priceCents)} />
            <Detail label="Reference" value={d.ref} />
          </dl>
          <div className="mt-6 flex flex-wrap gap-3">
            {cancelled ? (
              <Link href="/booking/demo" className={fernButton}>
                Book again
              </Link>
            ) : (
              <>
                <a href={`/booking/demo/bookings/${d.ref}/calendar.ics`} download className={fernButton}>
                  Add to calendar
                </a>
                <Link href={`/booking/demo/bookings/${d.ref}`} className={outlineButton}>
                  Change or cancel
                </Link>
              </>
            )}
          </div>
          <p className="mt-7 border-t border-fl-line pt-4 text-[13px] text-fl-muted">{EMAIL_DEMO_NOTE}</p>
        </div>
      </div>
    </article>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-[12px] font-semibold text-fl-muted">{label}</dt>
      <dd className="font-semibold">{value}</dd>
    </div>
  );
}
