import Link from "next/link";
import type { ChangeParty, EmailKind } from "@/db/schema/booking";
import { cancelAppointmentAction, markAppointmentAction } from "../actions";
import { statusOf } from "../calendar-layout";
import { formatPrice } from "../price";
import type { AppointmentView } from "../queries/appointments";
import { formatDuration, formatLongDate, formatShortDay, formatTime, formatTimeRange, studioDate } from "../time";
import { ActionButton } from "./ActionButton";
import { CancelDialog } from "./CancelDialog";
import { StatusLabel } from "./StatusLabel";
import { fernButton, outlineButton, panel, textLink } from "./styles";

const party = (by: ChangeParty | null) => (by === "studio" ? "the studio" : "the customer");
const when = (instant: Date) => `${formatShortDay(studioDate(instant))} at ${formatTime(instant)}`;

/**
 * One appointment as staff see it: the customer, the booking, its history, and what can be done now. Before it
 * starts: Move and Cancel. Once it has started: Mark done or Mark no-show; marked: Undo. Cancelled: read-only.
 * `moved` is set by the address after a move, and says so while the appointment is still on.
 */
export function AppointmentPanel({
  a,
  now,
  email,
  moved = false,
}: {
  a: AppointmentView;
  now: Date;
  email: { id: number; kind: EmailKind } | null;
  moved?: boolean;
}) {
  const date = studioDate(a.startsAt);
  const status = statusOf(a, now);
  const details: [string, string][] = [
    ["Service", a.serviceName],
    ["Stylist", a.staffName],
    ["Date", formatLongDate(date)],
    ["Time", formatTimeRange(a.startsAt, a.endsAt)],
    ["Length", formatDuration(a.durationMinutes)],
    ["Price", formatPrice(a.priceCents)],
    ["Reference", a.ref],
  ];
  const customer: [string, string][] = [
    ["Email", a.customerEmail],
    ["Phone", a.customerPhone ?? "Not given"],
    ["Note", a.note ?? "None"],
  ];
  const history = [
    `Booked ${when(a.bookedAt)}`,
    ...(a.changedAt ? [`Changed by ${party(a.changedBy)} ${when(a.changedAt)}`] : []),
    ...(a.cancelledAt ? [`Cancelled by ${party(a.cancelledBy)} ${when(a.cancelledAt)}`] : []),
  ];
  return (
    <div className="mx-auto max-w-[880px]">
      <Link href={`/booking/demo/calendar?date=${date}`} className={textLink}>
        Back to the calendar
      </Link>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <h1 className="text-[30px] leading-tight font-extrabold tracking-[-0.02em]">{a.customerName}</h1>
        <StatusLabel
          status={status}
          className={`rounded-full px-2.5 py-1 text-[13px] font-bold ${
            status === "cancelled" || status === "no_show" ? "bg-fl-danger/10 text-fl-danger" : "bg-fl-fern-soft text-fl-fern"
          }`}
        />
      </div>

      {moved && a.status === "booked" && (
        <p role="status" className="mt-5 rounded-xl bg-fl-fern-soft px-4 py-3 font-semibold">
          Appointment moved. The customer was sent an email.
        </p>
      )}
      <div className="mt-6 grid gap-5 md:grid-cols-[minmax(0,1fr)_280px]">
        <section aria-labelledby="appointment-heading" className={`${panel} p-5 sm:p-6`}>
          <h2 id="appointment-heading" className="font-bold">
            Appointment
          </h2>
          <DetailList rows={details} />
          <div className="mt-5 border-t border-fl-line pt-5">
            <Actions a={a} status={status} />
          </div>
        </section>
        <div className="space-y-5">
          <section aria-labelledby="customer-heading" className={`${panel} p-5`}>
            <h2 id="customer-heading" className="font-bold">
              Customer
            </h2>
            <DetailList rows={customer} single />
          </section>
          <section aria-labelledby="history-heading" className={`${panel} p-5`}>
            <h2 id="history-heading" className="font-bold">
              History
            </h2>
            <ul className="mt-2 space-y-1.5 text-[14px]">
              {history.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
            {email && (
              <Link href={`/booking/demo/emails/${email.id}`} className={`mt-3 inline-block text-[14px] ${textLink}`}>
                See the latest email
              </Link>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

function DetailList({ rows, single = false }: { rows: [string, string][]; single?: boolean }) {
  return (
    <dl className={`mt-3 grid gap-x-6 gap-y-3.5 ${single ? "" : "grid-cols-2 sm:grid-cols-3"}`}>
      {rows.map(([label, value]) => (
        <div key={label} className="min-w-0">
          <dt className="text-[12px] font-semibold text-fl-muted">{label}</dt>
          <dd className="mt-0.5 font-semibold break-words">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function Actions({ a, status }: { a: AppointmentView; status: ReturnType<typeof statusOf> }) {
  if (status === "cancelled") {
    return <p className="font-semibold">{"Cancelled appointments stay on record and can't be changed."}</p>;
  }
  if (status === "booked") {
    return (
      <div className="flex flex-wrap gap-3">
        <Link href={`/booking/demo/calendar/${a.ref}/move`} className={fernButton}>
          Move
        </Link>
        <CancelDialog
          action={cancelAppointmentAction}
          bookingRef={a.ref}
          triggerLabel="Cancel"
          question={`Cancel ${a.customerName}'s ${a.serviceName} on ${formatShortDay(studioDate(a.startsAt))} at ${formatTime(a.startsAt)}?`}
          detail="The time goes back on the calendar, and the customer gets an email from the studio saying sorry."
        />
      </div>
    );
  }
  if (status === "done" || status === "no_show") {
    return (
      <div className="flex flex-wrap items-center gap-3">
        <p className="font-semibold">{status === "done" ? "Marked done." : "Marked as a no-show."}</p>
        <ActionButton
          action={markAppointmentAction}
          fields={{ ref: a.ref, to: "booked" }}
          label="Undo"
          pendingLabel="Undoing…"
          className={outlineButton}
        />
      </div>
    );
  }
  return (
    <div className="flex flex-wrap gap-3">
      <ActionButton
        action={markAppointmentAction}
        fields={{ ref: a.ref, to: "done" }}
        label="Mark done"
        pendingLabel="Marking…"
        className={fernButton}
      />
      <ActionButton
        action={markAppointmentAction}
        fields={{ ref: a.ref, to: "no_show" }}
        label="Mark no-show"
        pendingLabel="Marking…"
        className={outlineButton}
      />
    </div>
  );
}
