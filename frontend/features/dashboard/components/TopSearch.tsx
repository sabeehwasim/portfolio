"use client";

import Form from "next/form";

/**
 * Searches orders from any page of the demo, and opens the Orders tab with the results. The text is 16px on
 * phones, below which mobile browsers zoom in on the field.
 */
export function TopSearch() {
  return (
    <Form action="/dashboard/demo/orders" role="search" className="ml-auto min-w-0 flex-1 md:w-60 md:flex-none">
      <input
        type="search"
        name="q"
        aria-label="Search orders"
        placeholder="Search orders"
        enterKeyHint="search"
        className="w-full rounded-lg border border-dw-line bg-dw-surface px-3 py-[7px] text-base placeholder:text-dw-muted md:text-[13px]"
      />
    </Form>
  );
}
