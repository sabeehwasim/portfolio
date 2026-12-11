import Link from "next/link";
import { formatMoney, type ShipByTone, shipByLabel } from "../copy";
import type { OrderRow } from "../queries/orders";
import { formatPlaced, formatShortDay } from "../time";
import { FocusKeepingList } from "./FocusKeepingList";
import { SelectAllBox, SelectBox } from "./Selection";
import { StatusMenu } from "./StatusMenu";
import { Swatch } from "./Swatch";

const TONES: Record<ShipByTone, string> = {
  danger: "font-bold text-dw-danger",
  mark: "rounded-[3px] bg-dw-mark px-1.5 font-bold",
  plain: "font-semibold",
};

/** How many swatches a row shows before "+N". */
const SWATCHES = 4;

const cell = "px-3 py-2 whitespace-nowrap";
// The tick box and the order number stay put while a phone scrolls the table sideways.
const tickCell = "sticky left-0 z-10 w-11 bg-dw-surface py-2 pr-1 pl-5";
const orderCell = "sticky left-11 z-10 bg-dw-surface px-3 py-2 shadow-[inset_-1px_0_0_var(--color-dw-line)] md:shadow-none";

/**
 * One page of orders. Wider than a phone, so it scrolls sideways inside its panel there. When a row leaves after
 * a status change (as under a status filter), keyboard focus moves to the same control in the next row.
 */
export function OrdersTable({
  rows,
  today,
  now,
  labelledBy,
}: {
  rows: OrderRow[];
  today: string;
  now: Date;
  /** The id of the heading that names the table. */
  labelledBy: string;
}) {
  return (
    <div className="overflow-x-auto">
      <table aria-labelledby={labelledBy} className="w-full min-w-[880px] border-collapse text-left text-[13px]">
        <thead>
          <tr className="border-t border-dw-line text-xs text-dw-muted">
            <th scope="col" className={tickCell}>
              <SelectAllBox />
            </th>
            <th scope="col" className={`${orderCell} font-semibold`}>
              Order
            </th>
            <th scope="col" className={`${cell} font-semibold`}>
              Placed
            </th>
            <th scope="col" className={`${cell} font-semibold`}>
              Customer
            </th>
            <th scope="col" className={`${cell} font-semibold`}>
              Items
            </th>
            <th scope="col" className={`${cell} text-right font-semibold`}>
              Total
            </th>
            <th scope="col" className={`${cell} font-semibold`}>
              Status
            </th>
            <th scope="col" className={`${cell} pr-5 font-semibold`}>
              Ship by
            </th>
          </tr>
        </thead>
        <FocusKeepingList as="tbody">
          {rows.map((row) => (
            <OrderLine key={row.id} row={row} today={today} now={now} />
          ))}
        </FocusKeepingList>
      </table>
    </div>
  );
}

function OrderLine({ row, today, now }: { row: OrderRow; today: string; now: Date }) {
  const hidden = row.items.length - SWATCHES;
  return (
    <tr className="h-12 border-t border-dw-line">
      <td className={tickCell}>
        <SelectBox id={row.id} number={row.number} />
      </td>
      <td className={orderCell}>
        <Link href={`/dashboard/demo/orders/${row.number}`} className="font-bold underline-offset-4 hover:underline">
          {`#${row.number}`}
        </Link>
      </td>
      <td className={`${cell} text-dw-muted`}>{formatPlaced(row.placedAt, now)}</td>
      <td className={`${cell} font-semibold`} data-testid="order-customer">
        {row.customerName}
      </td>
      <td className={cell}>
        <span className="flex items-center gap-2">
          <span
            aria-hidden="true"
            title={row.items.map((item) => `${item.quantity} × ${item.name}, ${item.variant}`).join("\n")}
            className="flex items-center gap-0.5"
          >
            {row.items.slice(0, SWATCHES).map((item) => (
              <Swatch key={item.productId} colour={item.colour} />
            ))}
            {hidden > 0 && <span className="ml-0.5 text-xs text-dw-muted">{`+${hidden}`}</span>}
          </span>
          <span>{`${row.itemCount} ${row.itemCount === 1 ? "item" : "items"}`}</span>
        </span>
      </td>
      <td className={`${cell} text-right font-semibold`}>{formatMoney(row.totalCents)}</td>
      <td className={cell}>
        <StatusMenu orderId={row.id} number={row.number} status={row.status} />
      </td>
      <td className={`${cell} pr-5`}>
        <ShipBy row={row} today={today} />
      </td>
    </tr>
  );
}

/** Still to pack: overdue in red, today highlighted, otherwise the day. Past packing, the date as a record. */
function ShipBy({ row, today }: { row: OrderRow; today: string }) {
  if (row.status !== "to_pack") return <span className="text-dw-muted">{formatShortDay(row.shipBy)}</span>;
  const due = shipByLabel(row.shipBy, today);
  return <span className={TONES[due.tone]}>{due.text}</span>;
}
