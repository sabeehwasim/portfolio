"use client";

import Form from "next/form";
import { usePathname, useSearchParams } from "next/navigation";
import { ORDER_DEFAULTS, parseOrderParams, searchParamsOf } from "../params";

/**
 * Searches orders from any page of the demo, and opens the Orders tab with the results. On the orders page it
 * shows the current search and keeps the filters and sort, starting again from the first page. The text is 16px
 * on phones, below which mobile browsers zoom in on the field.
 */
export function TopSearch() {
  const onOrders = usePathname() === "/dashboard/demo/orders";
  const search = useSearchParams();
  const params = onOrders ? parseOrderParams(searchParamsOf(search)) : ORDER_DEFAULTS;
  return (
    <Form action="/dashboard/demo/orders" role="search" className="ml-auto min-w-0 flex-1 md:w-60 md:flex-none">
      <input
        // A new search from elsewhere, or "Clear filters", replaces what the field shows.
        key={params.q}
        type="search"
        name="q"
        defaultValue={params.q}
        aria-label="Search orders"
        placeholder="Search orders"
        enterKeyHint="search"
        className="w-full rounded-lg border border-dw-line bg-dw-surface px-3 py-[7px] text-base placeholder:text-dw-muted md:text-[13px]"
      />
      {params.statuses.map((status) => (
        <input key={status} type="hidden" name="status" value={status} />
      ))}
      {params.placed !== ORDER_DEFAULTS.placed && <input type="hidden" name="placed" value={params.placed} />}
      {params.sort !== ORDER_DEFAULTS.sort && <input type="hidden" name="sort" value={params.sort} />}
    </Form>
  );
}
