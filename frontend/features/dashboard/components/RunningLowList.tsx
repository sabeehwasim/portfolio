import { coverLabel } from "../copy";
import { sellsOutSoon } from "../metrics";
import type { LowRow, TodayData } from "../queries/today";
import { FocusKeepingList } from "./FocusKeepingList";
import { EmptyRow, Panel } from "./Panel";
import { RestockDialog } from "./RestockDialog";
import { StockMeter } from "./StockMeter";
import { Swatch } from "./Swatch";

/** Products at or below their reorder point, soonest to sell out first, each with a way to restock it. */
export function RunningLowList({ low }: { low: TodayData["low"] }) {
  const { count, rows } = low;
  return (
    <Panel
      title="Running low"
      note={count > 0 ? `${count} ${count === 1 ? "product" : "products"}, soonest to sell out first` : undefined}
      href="/dashboard/demo/inventory?low=1"
      linkText="Inventory"
    >
      {rows.length === 0 ? (
        <EmptyRow>Every product is above its reorder point.</EmptyRow>
      ) : (
        <FocusKeepingList>
          {rows.map((product) => (
            <LowItem key={product.id} product={product} />
          ))}
        </FocusKeepingList>
      )}
    </Panel>
  );
}

/** One line from sm up; on phones the button goes full width under the product. */
function LowItem({ product }: { product: LowRow }) {
  const hot = product.stock <= 0 || sellsOutSoon(product.daysOfCover);
  return (
    <li className="grid grid-cols-[20px_minmax(0,1fr)_auto] items-center gap-x-3.5 gap-y-2.5 border-t border-dw-line py-2.5 sm:grid-cols-[20px_minmax(0,1fr)_92px_auto]">
      <Swatch colour={product.colour} size="large" />
      <div className="min-w-0">
        <p className="text-sm font-semibold">{`${product.name}, ${product.variant}`}</p>
        <StockMeter stock={product.stock} reorderPoint={product.reorderPoint} hot={hot} />
      </div>
      <div className="text-right">
        <p className={`text-sm font-bold ${hot ? "text-dw-danger" : ""}`}>{`${product.stock} left`}</p>
        <p className="text-xs text-dw-muted">{coverLabel(product.stock, product.daysOfCover)}</p>
      </div>
      <RestockDialog product={product} className="col-span-full w-full sm:col-span-1" />
    </li>
  );
}
