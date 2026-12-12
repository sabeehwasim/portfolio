import { hasOrderFilters, type OrderParams, orderSearch, ordersHref, withoutFilters } from "../params";
import { type OrderList, PAGE_SIZE } from "../queries/orders";
import { EmptyState } from "./EmptyState";
import { ExportLink } from "./ExportLink";
import { OrderFilters } from "./OrderFilters";
import { OrdersTable } from "./OrdersTable";
import { Pagination } from "./Pagination";
import { SelectionBar, SelectionProvider } from "./Selection";
import { outlineButton } from "./styles";

const HEADING_ID = "orders-heading";

/**
 * The orders page: heading and export, the filters, then one page of orders. The panel's top row stays in view
 * while the table scrolls, so the count, and the selection's buttons once orders are ticked, are always at hand.
 */
export function OrdersView({
  params,
  list,
  today,
  now,
}: {
  params: OrderParams;
  list: OrderList;
  today: string;
  now: Date;
}) {
  // The page actually shown, which differs from the URL's when that asked for a page past the end.
  const shown = { ...params, page: list.page };
  const noun = list.total === 1 ? "order" : "orders";
  const verb = list.total === 1 ? "matches" : "match";
  return (
    <>
      <div className="mb-[18px] flex flex-wrap items-center gap-x-3.5 gap-y-3">
        <h1 className="text-[34px] leading-none font-extrabold tracking-[-0.025em]">Orders</h1>
        <ExportLink
          href={`/dashboard/demo/orders/export.csv${orderSearch(params, { page: 1 })}`}
          className={`ml-auto ${outlineButton}`}
        >
          Export CSV
        </ExportLink>
      </div>
      <OrderFilters params={params} />
      <SelectionProvider key={orderSearch(shown)} ids={list.rows.map((row) => row.id)}>
        <section aria-labelledby={HEADING_ID} className="mt-4 rounded-[14px] border border-dw-line bg-dw-surface">
          <div className="sticky top-0 z-20 flex min-h-[60px] flex-wrap items-center gap-x-4 gap-y-2 rounded-t-[14px] bg-dw-surface px-5 py-3">
            <h2 id={HEADING_ID} className="text-[17px] font-bold">
              {hasOrderFilters(params) ? `${list.total} ${noun} ${verb}` : `${list.total} ${noun}`}
            </h2>
            <SelectionBar />
          </div>
          {list.rows.length === 0 ? (
            <EmptyState message="No orders match these filters." clearHref={ordersHref(withoutFilters(params))} />
          ) : (
            <OrdersTable rows={list.rows} today={today} now={now} labelledBy={HEADING_ID} />
          )}
          {list.pageCount > 1 && (
            <Pagination
              page={list.page}
              pageCount={list.pageCount}
              pageSize={PAGE_SIZE}
              total={list.total}
              href={(page) => ordersHref(shown, { page })}
            />
          )}
        </section>
      </SelectionProvider>
    </>
  );
}
