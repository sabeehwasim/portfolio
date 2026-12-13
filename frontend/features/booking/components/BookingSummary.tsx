import Link from "next/link";
import type { ReactNode } from "react";
import { formatPrice } from "../price";
import { formatDuration, formatLongDate, formatTime, studioDate } from "../time";
import { panel } from "./styles";

type Row = { label: string; value: ReactNode; href: string | null };

/**
 * The choices so far, each with "Change". Beside the steps on wide screens, above the step on phones.
 */
export function BookingSummary({
  service,
  stylist,
  startsAt,
  hrefs,
}: {
  service: { name: string; durationMinutes: number; priceCents: number };
  stylist: string | null;
  startsAt: Date | null;
  hrefs: { service: string; stylist: string; time: string | null };
}) {
  const rows: Row[] = [
    {
      label: "Service",
      value: (
        <>
          {service.name}
          <span className="block text-fl-muted">
            {formatDuration(service.durationMinutes)}, {formatPrice(service.priceCents)}
          </span>
        </>
      ),
      href: hrefs.service,
    },
  ];
  if (stylist !== null) rows.push({ label: "Stylist", value: stylist, href: hrefs.stylist });
  if (startsAt) {
    rows.push({
      label: "Time",
      value: (
        <>
          {formatLongDate(studioDate(startsAt))}
          <span className="block text-fl-muted">{formatTime(startsAt)}</span>
        </>
      ),
      href: hrefs.time,
    });
  }
  return (
    <section aria-labelledby="summary-heading" className={`${panel} p-5`}>
      <h2 id="summary-heading" className="text-[15px] font-bold">
        Your booking
      </h2>
      <dl className="mt-3 divide-y divide-fl-line">
        {rows.map((row) => (
          <div key={row.label} className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
            <div className="min-w-0 flex-1">
              <dt className="text-[12px] font-semibold text-fl-muted">{row.label}</dt>
              <dd className="mt-0.5 font-semibold">{row.value}</dd>
            </div>
            {row.href && (
              <Link
                href={row.href}
                aria-label={`Change ${row.label.toLowerCase()}`}
                className="text-[13px] font-semibold text-fl-fern underline underline-offset-4"
              >
                Change
              </Link>
            )}
          </div>
        ))}
      </dl>
    </section>
  );
}
