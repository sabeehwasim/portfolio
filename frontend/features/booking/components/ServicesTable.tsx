import Link from "next/link";
import { setServiceHiddenAction } from "../actions";
import { formatPrice } from "../price";
import type { ServiceSettings, ServiceState } from "../queries/settings";
import { formatDuration } from "../time";
import { ActionButton } from "./ActionButton";
import { outlineButton, panel, textLink } from "./styles";

const STATES: Record<ServiceState, { word: string; tone: string }> = {
  bookable: { word: "Bookable", tone: "text-fl-fern" },
  hidden: { word: "Hidden", tone: "text-fl-muted" },
  unstaffed: { word: "No stylist offers this", tone: "text-fl-danger" },
};

/**
 * Every service with its length, price, stylists and state, and Edit and Hide or Show. On phones the table scrolls
 * sideways inside its panel with the name column held in place.
 */
export function ServicesTable({ services, staffNames }: { services: ServiceSettings[]; staffNames: Map<number, string> }) {
  return (
    <div className={`${panel} relative overflow-x-auto`}>
      <table className="w-full min-w-[820px] border-collapse text-left text-[14px]">
        <caption className="sr-only">Services</caption>
        <thead className="text-[13px] text-fl-muted">
          <tr className="border-b border-fl-line">
            <th scope="col" className="sticky left-0 bg-fl-surface px-4 py-3 font-semibold">
              Service
            </th>
            <th scope="col" className="px-3 py-3 font-semibold">Category</th>
            <th scope="col" className="px-3 py-3 font-semibold">Length</th>
            <th scope="col" className="px-3 py-3 font-semibold">Price</th>
            <th scope="col" className="px-3 py-3 font-semibold">Stylists</th>
            <th scope="col" className="px-3 py-3 font-semibold">State</th>
            <th scope="col" className="px-4 py-3 font-semibold">
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {services.map((service) => {
            const state = STATES[service.state];
            const stylists = service.staffIds.map((id) => (staffNames.get(id) ?? "").split(" ")[0]).filter(Boolean);
            return (
              <tr key={service.id} className="border-b border-fl-line last:border-b-0">
                <th scope="row" className="sticky left-0 w-[150px] bg-fl-surface px-4 py-3 align-top font-semibold sm:w-[220px]">
                  {service.name}
                  {service.description && (
                    <span className="mt-0.5 block text-[13px] font-normal text-fl-muted">{service.description}</span>
                  )}
                </th>
                <td className="px-3 py-3 align-top">{service.category}</td>
                <td className="px-3 py-3 align-top whitespace-nowrap">{formatDuration(service.durationMinutes)}</td>
                <td className="px-3 py-3 align-top tabular-nums">{formatPrice(service.priceCents)}</td>
                <td className="px-3 py-3 align-top">{stylists.length > 0 ? stylists.join(", ") : "None"}</td>
                <td className={`px-3 py-3 align-top font-semibold ${state.tone}`}>{state.word}</td>
                <td className="px-4 py-2 align-top">
                  <div className="flex items-start justify-end gap-2">
                    <Link
                      href={`/booking/demo/settings/services/${service.id}`}
                      aria-label={`Edit ${service.name}`}
                      className={`${textLink} py-1.5`}
                    >
                      Edit
                    </Link>
                    <ActionButton
                      action={setServiceHiddenAction}
                      fields={{ id: service.id, hidden: service.hidden ? "false" : "true" }}
                      label={service.hidden ? "Show" : "Hide"}
                      pendingLabel="Saving…"
                      accessibleLabel={`${service.hidden ? "Show" : "Hide"} ${service.name}`}
                      className={`${outlineButton} px-3 py-1`}
                    />
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
