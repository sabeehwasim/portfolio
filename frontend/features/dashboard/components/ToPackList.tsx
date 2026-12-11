import Link from "next/link";
import { setStatusAction } from "../actions";
import { type ShipByTone, shipByLabel } from "../copy";
import type { ToPackRow, TodayData } from "../queries/today";
import { formatPlaced } from "../time";
import { ActionForm } from "./ActionForm";
import { FocusKeepingList } from "./FocusKeepingList";
import { EmptyRow, Panel } from "./Panel";
import { Swatch } from "./Swatch";

const TONES: Record<ShipByTone, string> = {
  danger: "text-dw-danger",
  mark: "justify-self-start rounded-[3px] bg-dw-mark px-1.5",
  plain: "",
};

/** The oldest orders still to pack: what is in each, when it must ship, and a button to mark it packed. */
export function ToPackList({ toPack, today, now }: { toPack: TodayData["toPack"]; today: string; now: Date }) {
  const { count, rows } = toPack;
  return (
    <Panel
      title="To pack"
      note={count > 0 ? `${count} ${count === 1 ? "order" : "orders"}, oldest first` : undefined}
      href="/dashboard/demo/orders"
      linkText="All orders"
    >
      {rows.length === 0 ? (
        <EmptyRow>Nothing is waiting to be packed.</EmptyRow>
      ) : (
        <FocusKeepingList>
          {rows.map((order) => (
            <OrderRow key={order.id} order={order} today={today} now={now} />
          ))}
        </FocusKeepingList>
      )}
    </Panel>
  );
}

/**
 * One line from md up. On phones the ship-by date sits beside the customer, the items go under the name and the
 * button takes the full width.
 */
function OrderRow({ order, today, now }: { order: ToPackRow; today: string; now: Date }) {
  const due = shipByLabel(order.shipBy, today);
  return (
    <li className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 border-t border-dw-line py-2.5 text-[13px] [grid-template-areas:'num_who_due'_'._items_items'_'button_button_button'] md:grid-cols-[74px_minmax(0,1fr)_150px_92px_104px] md:[grid-template-areas:'num_who_items_due_button']">
      <Link
        href={`/dashboard/demo/orders/${order.number}`}
        className="font-bold underline-offset-4 [grid-area:num] hover:underline"
      >
        {`#${order.number}`}
      </Link>
      <div className="min-w-0 [grid-area:who]">
        <p className="text-sm font-semibold">{order.customerName}</p>
        <p className="text-xs text-dw-muted">{formatPlaced(order.placedAt, now)}</p>
      </div>
      <ul className="flex flex-wrap gap-x-2 gap-y-1 [grid-area:items]">
        {order.items.map((item) => (
          <li
            key={item.productId}
            title={`${item.quantity} × ${item.name}, ${item.variant}`}
            className="flex items-center gap-1 text-xs text-dw-muted"
          >
            <Swatch colour={item.colour} />
            <span aria-hidden="true">{item.quantity}</span>
            <span className="sr-only">{`${item.quantity} of ${item.name}, ${item.variant}`}</span>
          </li>
        ))}
      </ul>
      <p className={`font-bold [grid-area:due] ${TONES[due.tone]}`}>
        {due.tone === "plain" ? (
          <>
            <span className="sr-only">Ship by</span> {due.text}
          </>
        ) : (
          due.text
        )}
      </p>
      <ActionForm
        action={setStatusAction}
        fields={{ orderId: order.id, status: "packed" }}
        label="Mark packed"
        pendingLabel="Marking…"
        className="[grid-area:button]"
      />
    </li>
  );
}
