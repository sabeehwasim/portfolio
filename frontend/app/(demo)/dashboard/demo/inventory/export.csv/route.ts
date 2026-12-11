import { inventoryCsv } from "@/features/dashboard/csv/write";
import { csvDownload } from "@/features/dashboard/export";
import { parseInventoryParams, searchParamsOf } from "@/features/dashboard/params";
import { listInventory } from "@/features/dashboard/queries/inventory";

/** Every product the list's current filters match, as a CSV file the import reads back, in the list's order. */
export async function GET(request: Request) {
  const params = parseInventoryParams(searchParamsOf(new URL(request.url).searchParams));
  return csvDownload("inventory", async (db, sandboxId, now) =>
    inventoryCsv((await listInventory(db, sandboxId, params, now)).rows),
  );
}
