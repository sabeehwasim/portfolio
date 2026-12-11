import { formatMoney } from "../copy";
import type { ReportData } from "../metrics";
import { Swatch } from "./Swatch";

/** Products ranked by revenue: swatch, name and amount, over a bar measured against the best seller's. */
export function BarList({
  products,
  labelledBy,
  emptyText,
}: {
  products: ReportData["topProducts"];
  labelledBy: string;
  emptyText: string;
}) {
  if (products.length === 0) return <p className="text-dw-muted">{emptyText}</p>;
  const top = Math.max(1, products[0].cents);
  return (
    <ol aria-labelledby={labelledBy} className="grid gap-3.5">
      {products.map((product) => (
        <li
          key={product.productId}
          className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5"
        >
          <Swatch colour={product.colour} />
          <p className="min-w-0">
            <span className="font-semibold">{product.name}</span> <span className="text-dw-muted">{product.variant}</span>
          </p>
          <span className="font-semibold tabular-nums">{formatMoney(product.cents)}</span>
          <span aria-hidden="true" className="col-span-2 col-start-2 h-1.5 overflow-hidden rounded-full bg-dw-page">
            <span className="block h-full rounded-full bg-dw-ink" style={{ width: `${(100 * product.cents) / top}%` }} />
          </span>
        </li>
      ))}
    </ol>
  );
}
