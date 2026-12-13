import Link from "next/link";
import type { ChangeParty } from "@/db/schema/booking";
import { changeBookingAction, moveAppointmentAction } from "../actions";
import type { Stylist, TimeStep } from "../book-flow";
import { TAKEN_MESSAGE } from "../copy";
import type { AppointmentView } from "../queries/appointments";
import type { Who } from "../slots";
import { formatLongDate, formatShortDay, formatTime, formatTimeRange, studioDate } from "../time";
import { ConfirmForm } from "./ConfirmForm";
import { panel, textLink } from "./styles";
import { TimePicker } from "./TimePicker";

const WORDS = {
  customer: {
    back: "Back to your booking",
    title: "Change time",
    confirm: "Confirm change",
    pending: "Changing…",
    action: changeBookingAction,
  },
  studio: {
    back: "Back to the appointment",
    title: "Move appointment",
    confirm: "Confirm move",
    pending: "Moving…",
    action: moveAppointmentAction,
  },
} as const;

/**
 * A customer's "Change time", or the studio's "Move": the time step again for the same service, starting with the
 * same stylist and with a switch to anyone available, then one confirm. Staff choose from now to 60 days ahead.
 */
export function ChangeView({
  by = "customer",
  booking,
  stylists,
  who,
  time,
  chosen,
  taken,
  hrefFor,
}: {
  by?: ChangeParty;
  booking: AppointmentView;
  stylists: Stylist[];
  who: Who;
  time: TimeStep;
  chosen: Date | null;
  taken: boolean;
  hrefFor: (choice: { who?: Who; date?: string; start?: Date }) => string;
}) {
  const stylistName = who === "any" ? "anyone available" : (stylists.find((s) => s.id === who)?.name ?? "");
  const words = WORDS[by];
  const backHref = by === "customer" ? `/booking/demo/bookings/${booking.ref}` : `/booking/demo/calendar/${booking.ref}`;
  const whose = by === "customer" ? "Your" : `${booking.customerName}'s`;
  return (
    <div className="mx-auto max-w-[960px]">
      <Link href={backHref} className={textLink}>
        {words.back}
      </Link>
      <h1 className="mt-3 text-[30px] leading-tight font-extrabold tracking-[-0.02em] sm:text-[36px]">{words.title}</h1>
      <p className="mt-2 text-[15px] text-fl-muted">
        {whose} {booking.serviceName} is on {formatLongDate(studioDate(booking.startsAt))},{" "}
        {formatTimeRange(booking.startsAt, booking.endsAt)}, with {booking.staffName}.
        {by === "studio" && " Staff can move it to any free time from now to 60 days ahead."}
      </p>

      <section aria-labelledby="change-heading" className={`${panel} mt-6 p-5 sm:p-7`}>
        <h2 id="change-heading" className="text-[22px] font-bold tracking-[-0.01em]">
          {chosen ? "Confirm the new time" : "Choose a new time"}
        </h2>
        {chosen ? (
          <div className="mt-4 space-y-4">
            <p className="text-[17px]">
              Move it to <strong>{formatShortDay(studioDate(chosen))} at {formatTime(chosen)}</strong> with {stylistName}?
            </p>
            <ConfirmForm
              action={words.action}
              fields={{ ref: booking.ref, who: String(who), startsAt: chosen.toISOString() }}
              label={words.confirm}
              pendingLabel={words.pending}
            />
            <Link href={hrefFor({ who, date: studioDate(chosen) })} className={textLink}>
              Choose another time
            </Link>
          </div>
        ) : (
          <div className="mt-4">
            <nav aria-label="Stylist" className="mb-5 flex flex-wrap gap-2">
              {[{ id: "any" as const, name: "Anyone available" }, ...stylists].map((option) => {
                const current = option.id === who;
                return (
                  <Link
                    key={option.id}
                    href={hrefFor({ who: option.id, date: time.date })}
                    aria-current={current ? "true" : undefined}
                    className={`rounded-full border px-3.5 py-1.5 text-[14px] ${
                      current
                        ? "border-fl-fern bg-fl-fern-soft font-bold text-fl-ink"
                        : "border-fl-line bg-fl-surface font-medium text-fl-muted hover:text-fl-ink"
                    }`}
                  >
                    {option.name}
                  </Link>
                );
              })}
            </nav>
            {taken && (
              <p role="alert" className="mb-5 rounded-xl bg-fl-danger/10 px-4 py-3 font-semibold text-fl-danger">
                {TAKEN_MESSAGE}
              </p>
            )}
            <TimePicker
              days={time.days}
              date={time.date}
              times={time.times}
              hrefForDate={(date) => hrefFor({ who, date })}
              hrefForTime={(start) => hrefFor({ who, start })}
              earlierHref={time.earlier ? hrefFor({ who, date: time.earlier }) : null}
              laterHref={time.later ? hrefFor({ who, date: time.later }) : null}
            />
          </div>
        )}
      </section>
    </div>
  );
}
