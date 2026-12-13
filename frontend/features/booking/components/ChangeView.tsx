import Link from "next/link";
import { changeBookingAction } from "../actions";
import type { Stylist, TimeStep } from "../book-flow";
import { TAKEN_MESSAGE } from "../copy";
import type { AppointmentView } from "../queries/appointments";
import type { Who } from "../slots";
import { formatLongDate, formatShortDay, formatTime, formatTimeRange, studioDate } from "../time";
import { ConfirmForm } from "./ConfirmForm";
import { panel, textLink } from "./styles";
import { TimePicker } from "./TimePicker";

/**
 * A customer's "Change time": the time step again for the same service, starting with the same stylist and with a
 * switch to anyone available, then one confirm.
 */
export function ChangeView({
  booking,
  stylists,
  who,
  time,
  chosen,
  taken,
  hrefFor,
}: {
  booking: AppointmentView;
  stylists: Stylist[];
  who: Who;
  time: TimeStep;
  chosen: Date | null;
  taken: boolean;
  hrefFor: (choice: { who?: Who; date?: string; start?: Date }) => string;
}) {
  const stylistName = who === "any" ? "anyone available" : (stylists.find((s) => s.id === who)?.name ?? "");
  return (
    <div className="mx-auto max-w-[960px]">
      <Link href={`/booking/demo/bookings/${booking.ref}`} className={textLink}>
        Back to your booking
      </Link>
      <h1 className="mt-3 text-[30px] leading-tight font-extrabold tracking-[-0.02em] sm:text-[36px]">Change time</h1>
      <p className="mt-2 text-[15px] text-fl-muted">
        Your {booking.serviceName} is on {formatLongDate(studioDate(booking.startsAt))},{" "}
        {formatTimeRange(booking.startsAt, booking.endsAt)}, with {booking.staffName}.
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
              action={changeBookingAction}
              fields={{ ref: booking.ref, who: String(who), startsAt: chosen.toISOString() }}
              label="Confirm change"
              pendingLabel="Changing…"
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
