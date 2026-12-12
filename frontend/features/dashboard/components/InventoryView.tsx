import {
  hasInventoryFilters,
  type InventoryParams,
  inventoryHref,
  inventorySearch,
  withoutInventoryFilters,
} from "../params";
import type { InventoryList } from "../queries/inventory";
import { EmptyState } from "./EmptyState";
import { ExportLink } from "./ExportLink";
import { InventoryFilters } from "./InventoryFilters";
import { InventoryTable } from "./InventoryTable";
import { outlineButton } from "./styles";

const HEADING_ID = "inventory-heading";

/** The inventory page: heading and export, the filters, then every product that matches. */
export function InventoryView({ params, list }: { params: InventoryParams; list: InventoryList }) {
  const count = list.rows.length;
  const noun = count === 1 ? "product" : "products";
  const verb = count === 1 ? "matches" : "match";
  return (
    <>
      <div className="mb-[18px] flex flex-wrap items-center gap-x-3.5 gap-y-3">
        <h1 className="text-[34px] leading-none font-extrabold tracking-[-0.025em]">Inventory</h1>
        <ExportLink
          href={`/dashboard/demo/inventory/export.csv${inventorySearch(params)}`}
          className={`ml-auto ${outlineButton}`}
        >
          Export CSV
        </ExportLink>
      </div>
      <InventoryFilters params={params} categories={list.categories} />
      <section aria-labelledby={HEADING_ID} className="mt-4 rounded-[14px] border border-dw-line bg-dw-surface">
        <div className="flex min-h-[60px] items-center px-5 py-3">
          <h2 id={HEADING_ID} className="text-[17px] font-bold">
            {hasInventoryFilters(params) ? `${count} ${noun} ${verb}` : `${count} ${noun}`}
          </h2>
        </div>
        {count === 0 ? (
          <EmptyState
            message="No products match these filters."
            clearHref={inventoryHref(withoutInventoryFilters(params))}
          />
        ) : (
          <InventoryTable rows={list.rows} labelledBy={HEADING_ID} />
        )}
      </section>
    </>
  );
}
