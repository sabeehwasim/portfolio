import { coverLabel, formatMoney } from "../copy";
import { sellsOutSoon } from "../metrics";
import type { InventoryRow } from "../queries/inventory";
import { FocusKeepingList } from "./FocusKeepingList";
import { InlineNumber } from "./InlineNumber";
import { RestockDialog } from "./RestockDialog";
import { Swatch } from "./Swatch";

const STATES: Record<InventoryRow["state"], { label: string; className: string }> = {
  ok: { label: "OK", className: "text-dw-muted" },
  low: { label: "Low", className: "rounded-[3px] bg-dw-mark px-1.5 font-bold" },
  out: { label: "Out of stock", className: "font-bold text-dw-danger" },
};

const cell = "px-3 py-2 whitespace-nowrap";
// The product stays put while a phone scrolls the table sideways, so each row still says what it is.
const productCell =
  "sticky left-0 z-10 bg-dw-surface py-2 pr-3 pl-4 text-left sm:pl-5 shadow-[inset_-1px_0_0_var(--color-dw-line)] md:shadow-none";

/**
 * Products with their numbers, days of stock left and state. Stock and the reorder point are edited in place,
 * and each product can be restocked. Wider than a phone, so it scrolls sideways inside its panel there. When a
 * row leaves after a change (as under "Running low only"), keyboard focus moves to the same control in the next.
 */
export function InventoryTable({ rows, labelledBy }: { rows: InventoryRow[]; labelledBy: string }) {
  return (
    // Relative, so the screen-reader-only text in the far columns, which is absolutely positioned, scrolls with
    // the table instead of widening the page.
    <div className="relative overflow-x-auto">
      <table aria-labelledby={labelledBy} className="w-full min-w-[960px] border-collapse text-left text-[13px]">
        <thead>
          <tr className="border-t border-dw-line text-xs text-dw-muted">
            <th scope="col" className={`${productCell} font-semibold`}>
              Product
            </th>
            <th scope="col" className={`${cell} font-semibold`}>
              SKU
            </th>
            <th scope="col" className={`${cell} text-right font-semibold`}>
              Price
            </th>
            <th scope="col" className={`${cell} text-right font-semibold`}>
              Stock
            </th>
            <th scope="col" className={`${cell} text-right font-semibold`}>
              Reorder point
            </th>
            <th scope="col" className={`${cell} font-semibold`}>
              Days of stock left
            </th>
            <th scope="col" className={`${cell} font-semibold`}>
              State
            </th>
            <th scope="col" className={`${cell} pr-5`}>
              <span className="sr-only">Restock</span>
            </th>
          </tr>
        </thead>
        <FocusKeepingList as="tbody">
          {rows.map((row) => (
            <ProductLine key={row.id} row={row} />
          ))}
        </FocusKeepingList>
      </table>
    </div>
  );
}

function ProductLine({ row }: { row: InventoryRow }) {
  const hot = row.stock <= 0 || sellsOutSoon(row.daysOfCover);
  const state = STATES[row.state];
  return (
    <tr className="h-14 border-t border-dw-line">
      <th scope="row" className={`${productCell} font-normal`}>
        <span className="flex items-center gap-2.5 sm:gap-3">
          <Swatch colour={row.colour} size="large" />
          <span className="block max-w-[7.5rem] sm:max-w-none">
            <span className="block font-semibold">{row.name}</span>
            <span className="block text-xs text-dw-muted">{row.variant}</span>
          </span>
        </span>
      </th>
      <td className={`${cell} tracking-wide text-dw-muted`}>{row.sku}</td>
      <td className={`${cell} text-right tabular-nums`}>{formatMoney(row.priceCents)}</td>
      <td className={`${cell} py-1 text-right`}>
        <InlineNumber productId={row.id} field="stock" value={row.stock} name={row.name} variant={row.variant} />
      </td>
      <td className={`${cell} py-1 text-right`}>
        <InlineNumber
          productId={row.id}
          field="reorderPoint"
          value={row.reorderPoint}
          name={row.name}
          variant={row.variant}
        />
      </td>
      <td className={`${cell} ${hot ? "font-bold text-dw-danger" : ""}`}>{coverLabel(row.stock, row.daysOfCover)}</td>
      <td className={cell}>
        <span data-testid="stock-state" className={state.className}>
          {state.label}
        </span>
      </td>
      <td className={`${cell} pr-5 text-right`}>
        <RestockDialog product={row} />
      </td>
    </tr>
  );
}
