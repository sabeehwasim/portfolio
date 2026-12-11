import type { Metadata } from "next";
import { Suspense } from "react";
import { OrderDetailView, OrderMissing } from "@/features/dashboard/components/OrderDetailView";
import { OrderDetailSkeleton } from "@/features/dashboard/components/skeletons";
import { requireLiveCopy } from "@/features/dashboard/demo-session";
import { parseOrderNumber } from "@/features/dashboard/params";
import { getOrderByNumber } from "@/features/dashboard/queries/orders";
import { storeDate } from "@/features/dashboard/time";

type Props = PageProps<"/dashboard/demo/orders/[number]">;

/** "Order #10482" in the tab, without asking the database: the page itself says when there's no such order. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const number = parseOrderNumber((await params).number);
  return { title: number === null ? "Order" : `Order #${number}` };
}

export default function OrderPage({ params }: Props) {
  return (
    <Suspense fallback={<OrderDetailSkeleton />}>
      <Order params={params} />
    </Suspense>
  );
}

/** One order in the visitor's copy, a note when the copy has no such order, or the start card without a copy. */
async function Order({ params }: { params: Props["params"] }) {
  const { db, sandboxId, now } = await requireLiveCopy();
  const raw = (await params).number;
  const number = parseOrderNumber(raw);
  const order = number === null ? null : await getOrderByNumber(db, sandboxId, number);
  if (!order) return <OrderMissing number={raw} />;
  return <OrderDetailView order={order} today={storeDate(now)} now={now} />;
}
