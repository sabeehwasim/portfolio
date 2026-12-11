import Form from "next/form";
import Link from "next/link";
import { ORDER_STATUSES } from "@/db/schema/order-statuses";
import { STATUS_LABELS } from "../copy";
import {
  hasOrderFilters,
  type OrderParams,
  type OrderSort,
  orderSearch,
  ordersHref,
  type PlacedFilter,
  withoutFilters,
} from "../params";

const PLACED_LABELS: Record<PlacedFilter, string> = {
  all: "Any time",
  today: "Today",
  "7d": "Last 7 days",
  "30d": "Last 30 days",
};

const SORT_LABELS: Record<OrderSort, string> = {
  newest: "Newest first",
  oldest: "Oldest first",
  total: "Highest total",
  "ship-by": "Ship-by date",
};

const select =
  "rounded-lg border border-dw-line bg-dw-surface py-1.5 pr-8 pl-2.5 text-[13px] font-semibold hover:border-dw-ink";

/**
 * Status, placed date and sort, sent as a GET so they land in the URL. The search travels along unseen. The form
 * is keyed by the URL, so a change made elsewhere (the top-bar search, "Clear filters") shows here at once.
 */
export function OrderFilters({ params }: { params: OrderParams }) {
  return (
    <Form
      key={orderSearch(params)}
      action="/dashboard/demo/orders"
      className="flex flex-wrap items-end gap-x-5 gap-y-3 rounded-[14px] border border-dw-line bg-dw-surface px-5 py-4"
    >
      {params.q && <input type="hidden" name="q" value={params.q} />}
      <fieldset className="min-w-0">
        <legend className="mb-1.5 text-xs font-semibold text-dw-muted">Status</legend>
        <div className="flex flex-wrap gap-1.5">
          {ORDER_STATUSES.map((status) => (
            <label
              key={status}
              className="flex cursor-pointer items-center gap-2 rounded-full border border-dw-line py-1 pr-3 pl-2 text-[13px] font-semibold has-checked:border-dw-ink has-checked:bg-dw-page"
            >
              <input
                type="checkbox"
                name="status"
                value={status}
                defaultChecked={params.statuses.includes(status)}
                className="size-4 cursor-pointer accent-dw-ink"
              />
              {STATUS_LABELS[status]}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="flex flex-wrap items-end gap-x-5 gap-y-3">
        <label className="flex flex-col gap-1.5 text-xs font-semibold text-dw-muted">
          Placed
          <select name="placed" defaultValue={params.placed} className={`${select} text-dw-ink`}>
            {Object.entries(PLACED_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1.5 text-xs font-semibold text-dw-muted">
          Sort
          <select name="sort" defaultValue={params.sort} className={`${select} text-dw-ink`}>
            {Object.entries(SORT_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <div className="flex items-center gap-4">
          <button
            type="submit"
            className="rounded-lg bg-dw-ink px-4 py-[7px] text-[13px] font-semibold text-white hover:bg-dw-ink/85"
          >
            Apply
          </button>
          {hasOrderFilters(params) && (
            <Link
              href={ordersHref(withoutFilters(params))}
              className="text-[13px] font-bold text-dw-link underline underline-offset-4"
            >
              Clear filters
            </Link>
          )}
        </div>
      </div>
    </Form>
  );
}
