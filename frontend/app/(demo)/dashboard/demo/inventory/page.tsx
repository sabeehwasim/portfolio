import type { Metadata } from "next";
import { Suspense } from "react";
import { InventoryView } from "@/features/dashboard/components/InventoryView";
import { InventorySkeleton } from "@/features/dashboard/components/skeletons";
import { requireLiveCopy } from "@/features/dashboard/demo-session";
import { parseInventoryParams, type SearchParams } from "@/features/dashboard/params";
import { listInventory } from "@/features/dashboard/queries/inventory";

export const metadata: Metadata = { title: "Inventory" };

export default function InventoryPage({ searchParams }: PageProps<"/dashboard/demo/inventory">) {
  return (
    <Suspense fallback={<InventorySkeleton />}>
      <Inventory searchParams={searchParams} />
    </Suspense>
  );
}

/** The visitor's products under the URL's filters, or back to the start card without a live copy. */
async function Inventory({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const { db, sandboxId, now } = await requireLiveCopy();
  const params = parseInventoryParams(await searchParams);
  const list = await listInventory(db, sandboxId, params, now);
  return <InventoryView params={params} list={list} />;
}
