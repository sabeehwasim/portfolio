import Link from "next/link";
import type { ReactNode } from "react";
import { formatMoney, type ShipByTone, shipByLabel } from "../copy";
import type { OrderDetail } from "../queries/orders";
import { formatPlaced, formatShortDay } from "../time";
import { StatusMenu } from "./StatusMenu";
import { Swatch } from "./Swatch";

const panel = "rounded-[14px] border border-dw-line bg-dw-surface";

/** For an order still to pack, a word beside its ship-by date when that date is today or has passed. */
const DUE_TAGS: Record<ShipByTone, { text: string; className: string } | null> = {
  danger: { text: "Overdue", className: "font-bold text-dw-danger" },
  mark: { text: "Today", className: "rounded-[3px] bg-dw-mark px-1.5 font-bold" },
  plain: null,
};

/**
 * One order: its status with the same menu as the list, what was bought at what price, the total, who it goes
 * to, and when it was placed, must ship and last changed. Lines stack under each other on phones too, so nothing
 * needs to scroll sideways.
 */
export function OrderDetailView({ order, today, now }: { order: OrderDetail; today: string; now: Date }) {
  const due = order.status === "to_pack" ? DUE_TAGS[shipByLabel(order.shipBy, today).tone] : null;
  return (
    <>
      <BackToOrders />
      <div className="mb-[18px] flex flex-wrap items-center gap-x-4 gap-y-3">
        <h1 className="text-[34px] leading-none font-extrabold tracking-[-0.025em]">{`Order #${order.number}`}</h1>
        <StatusMenu orderId={order.id} number={order.number} status={order.status} />
      </div>
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <section aria-labelledby="order-items" className={panel}>
          <h2 id="order-items" className="px-5 pt-[18px] pb-3 text-[17px] font-bold">
            Items
          </h2>
          <ul>
            {order.lines.map((line) => (
              <li
                key={line.productId}
                className="grid grid-cols-[26px_minmax(0,1fr)_auto] items-start gap-x-3 border-t border-dw-line px-5 py-3"
              >
                <span className="pt-0.5">
                  <Swatch colour={line.colour} size="large" />
                </span>
                <div className="min-w-0">
                  <p className="font-semibold">{line.name}</p>
                  <p className="flex flex-wrap gap-x-2.5 text-xs text-dw-muted">
                    <span>{line.variant}</span>
                    <span className="tracking-wide">{line.sku}</span>
                  </p>
                </div>
                <div className="text-right">
                  <p className="font-semibold">{formatMoney(line.lineCents)}</p>
                  <p className="text-xs whitespace-nowrap text-dw-muted">{`${line.quantity} × ${formatMoney(line.unitPriceCents)}`}</p>
                </div>
              </li>
            ))}
          </ul>
          <div className="flex items-baseline border-t border-dw-line px-5 py-4">
            <p className="font-semibold">Total</p>
            <p className="ml-auto text-[22px] font-extrabold tracking-[-0.02em]">{formatMoney(order.totalCents)}</p>
          </div>
        </section>
        <section aria-labelledby="order-customer" className={`${panel} px-5 pt-[18px] pb-5`}>
          <h2 id="order-customer" className="text-[17px] font-bold">
            Customer
          </h2>
          <p className="mt-2 text-[15px] font-semibold">{order.customerName}</p>
          <p className="text-dw-muted">{order.shipCity}</p>
          <dl className="mt-4 grid gap-2.5 border-t border-dw-line pt-4">
            <Fact label="Placed">{formatPlaced(order.placedAt, now)}</Fact>
            <Fact label="Ship by">
              {formatShortDay(order.shipBy)}
              {due && (
                <>
                  {" "}
                  <span className={due.className}>{due.text}</span>
                </>
              )}
            </Fact>
            <Fact label="Last status change">{formatPlaced(order.statusChangedAt, now)}</Fact>
          </dl>
        </section>
      </div>
    </>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-4">
      <dt className="text-dw-muted">{label}</dt>
      <dd className="font-semibold">{children}</dd>
    </div>
  );
}

/** An address that names no order in the visitor's copy, shown inside the demo rather than as the site's 404. */
export function OrderMissing({ number }: { number: string }) {
  return (
    <div className={`${panel} mx-auto max-w-lg px-6 py-8`}>
      <h1 className="text-[22px] leading-tight font-extrabold tracking-[-0.015em] [overflow-wrap:anywhere]">
        {`Order #${number} isn't in your demo copy.`}
      </h1>
      <div className="mt-4">
        <BackToOrders />
      </div>
    </div>
  );
}

function BackToOrders() {
  return (
    <Link
      href="/dashboard/demo/orders"
      className="mb-3 inline-flex items-center gap-1 text-[13px] font-bold text-dw-link underline-offset-4 hover:underline"
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 16 16"
        className="size-3.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M10 3.5 5.5 8l4.5 4.5" />
      </svg>
      Back to orders
    </Link>
  );
}
