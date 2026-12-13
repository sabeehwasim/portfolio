import Link from "next/link";
import { CATEGORIES } from "../data/studio";
import { formatPrice } from "../price";
import type { BookableService } from "../queries/services";
import { formatDuration } from "../time";

/** Step 1: the services customers can book, by category, each a link to the next step. */
export function ServiceList({ services, hrefFor }: { services: BookableService[]; hrefFor: (id: number) => string }) {
  if (services.length === 0) {
    return <p className="rounded-xl bg-fl-page px-4 py-5 font-semibold">{"There's nothing to book right now."}</p>;
  }
  const categories = [
    ...CATEGORIES.filter((c) => services.some((s) => s.category === c)),
    ...new Set(services.map((s) => s.category).filter((c) => !(CATEGORIES as readonly string[]).includes(c))),
  ];
  return (
    <div className="space-y-7">
      {categories.map((category) => (
        <section key={category} aria-labelledby={`category-${category}`}>
          <h3 id={`category-${category}`} className="text-[17px] font-bold">
            {category}
          </h3>
          <ul className="mt-3 divide-y divide-fl-line overflow-hidden rounded-xl border border-fl-line bg-fl-surface">
            {services
              .filter((s) => s.category === category)
              .map((service) => (
                <li key={service.id}>
                  <Link href={hrefFor(service.id)} className="group flex items-center gap-4 px-4 py-3.5 hover:bg-fl-fern-soft/60">
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold group-hover:text-fl-fern">{service.name}</span>
                      {service.description && (
                        <span className="mt-0.5 block text-[13px] text-fl-muted">{service.description}</span>
                      )}
                    </span>
                    <span className="shrink-0 text-right">
                      <span className="block font-bold tabular-nums">{formatPrice(service.priceCents)}</span>
                      <span className="block text-[13px] text-fl-muted">{formatDuration(service.durationMinutes)}</span>
                    </span>
                  </Link>
                </li>
              ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
