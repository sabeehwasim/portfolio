import type { Metadata } from "next";
import { Suspense } from "react";
import { OrdersView } from "@/features/dashboard/components/OrdersView";
import { OrdersSkeleton } from "@/features/dashboard/components/skeletons";
import { requireLiveCopy } from "@/features/dashboard/demo-session";
import { parseOrderParams, type SearchParams } from "@/features/dashboard/params";
import { listOrders } from "@/features/dashboard/queries/orders";
import { storeDate } from "@/features/dashboard/time";

export const metadata: Metadata = { title: "Orders" };

export default function OrdersPage({ searchParams }: PageProps<"/dashboard/demo/orders">) {
  return (
    <Suspense fallback={<OrdersSkeleton />}>
      <Orders searchParams={searchParams} />
    </Suspense>
  );
}

/** One page of the visitor's orders under the URL's filters, or back to the start card without a live copy. */
async function Orders({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const { db, sandboxId, now } = await requireLiveCopy();
  const params = parseOrderParams(await searchParams);
  const list = await listOrders(db, sandboxId, params, now);
  return <OrdersView params={params} list={list} today={storeDate(now)} now={now} />;
}
