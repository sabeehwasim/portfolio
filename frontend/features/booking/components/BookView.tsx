import type { BookFlow } from "../book-flow";
import { bookHref } from "../book-flow";
import { TAKEN_MESSAGE, UNAVAILABLE_MESSAGE } from "../copy";
import { STUDIO_NAME } from "../data/studio";
import type { Span } from "../slots";
import { formatClock, weekdayName } from "../time";
import { BookingSummary } from "./BookingSummary";
import { DetailsForm } from "./DetailsForm";
import { ServiceList } from "./ServiceList";
import { Steps } from "./Steps";
import { StylistList } from "./StylistList";
import { panel } from "./styles";
import { TimePicker } from "./TimePicker";

const HEADINGS = { 1: "Choose a service", 2: "Choose a stylist", 3: "Choose a time", 4: "Your details" } as const;

/** The customer's booking page: the steps, the current step, and what's chosen so far. */
export function BookView({ flow }: { flow: BookFlow }) {
  const service = flow.step === 1 ? null : flow.service;
  const who = flow.step === 3 || flow.step === 4 ? flow.who : undefined;
  const dateOf = flow.step === 3 ? flow.time.date : undefined;
  const hrefs = [
    bookHref({}),
    service ? bookHref({ service: service.id }) : null,
    service && who !== undefined ? bookHref({ service: service.id, stylist: who, date: dateOf }) : null,
    null,
  ];
  const stylistName =
    flow.step === 3 || flow.step === 4 ? (flow.stylist?.name ?? "Anyone available") : null;

  return (
    <div className="mx-auto max-w-[960px]">
      <header>
        <p className="font-semibold text-fl-fern">{STUDIO_NAME}</p>
        <h1 className="mt-1 text-[30px] leading-tight font-extrabold tracking-[-0.02em] sm:text-[36px]">
          Book an appointment
        </h1>
      </header>
      <div className="mt-5">
        <Steps current={flow.step} hrefs={hrefs} />
      </div>
      <div className="mt-6 grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <aside className="lg:sticky lg:top-6 lg:order-last">
          {service ? (
            <BookingSummary
              service={service}
              stylist={stylistName}
              startsAt={flow.step === 4 ? flow.startsAt : null}
              hrefs={{ service: hrefs[0] ?? "/booking/demo", stylist: hrefs[1] ?? "/booking/demo", time: hrefs[2] }}
            />
          ) : (
            flow.step === 1 && <OpeningHours hours={flow.hours} />
          )}
        </aside>
        <section aria-labelledby="step-heading" className={`${panel} p-5 sm:p-7`}>
          <h2 id="step-heading" className="text-[22px] font-bold tracking-[-0.01em]">
            {HEADINGS[flow.step]}
          </h2>
          <div className="mt-5">
            <StepBody flow={flow} />
          </div>
        </section>
      </div>
    </div>
  );
}

function StepBody({ flow }: { flow: BookFlow }) {
  switch (flow.step) {
    case 1:
      return <ServiceList services={flow.services} hrefFor={(id) => bookHref({ service: id })} />;
    case 2:
      return (
        <StylistList stylists={flow.stylists} hrefFor={(who) => bookHref({ service: flow.service.id, stylist: who })} />
      );
    case 3: {
      const base = { service: flow.service.id, stylist: flow.who };
      return (
        <>
          {flow.gone && (
            <p role="alert" className="mb-5 rounded-xl bg-fl-danger/10 px-4 py-3 font-semibold text-fl-danger">
              {flow.gone === "taken" ? TAKEN_MESSAGE : UNAVAILABLE_MESSAGE}
            </p>
          )}
          <TimePicker
            days={flow.time.days}
            date={flow.time.date}
            times={flow.time.times}
            hrefForDate={(date) => bookHref({ ...base, date })}
            hrefForTime={(start) => bookHref({ ...base, start })}
            earlierHref={flow.time.earlier ? bookHref({ ...base, date: flow.time.earlier }) : null}
            laterHref={flow.time.later ? bookHref({ ...base, date: flow.time.later }) : null}
          />
        </>
      );
    }
    case 4:
      return (
        <DetailsForm slot={{ serviceId: flow.service.id, who: flow.who, startsAt: flow.startsAt.toISOString() }} />
      );
  }
}

/** Step 1's side card: the studio's week, so the page reads like the studio's own. */
function OpeningHours({ hours }: { hours: (Span | null)[] }) {
  return (
    <section aria-labelledby="hours-heading" className={`${panel} p-5`}>
      <h2 id="hours-heading" className="text-[15px] font-bold">
        Opening hours
      </h2>
      <dl className="mt-3 space-y-1.5 text-[14px]">
        {hours.map((span, weekday) => (
          <div key={weekday} className="flex justify-between gap-3">
            <dt className="text-fl-muted">{weekdayName(weekday)}</dt>
            <dd className="font-semibold tabular-nums">
              {span ? `${formatClock(span.starts)} to ${formatClock(span.ends)}` : "Closed"}
            </dd>
          </div>
        ))}
      </dl>
      <p className="mt-4 text-[13px] text-fl-muted">A demo studio: the bookings are sample data.</p>
    </section>
  );
}
