import { ordersCsv } from "@/features/dashboard/csv/write";
import { csvDownload } from "@/features/dashboard/export";
import { parseOrderParams, searchParamsOf } from "@/features/dashboard/params";
import { ordersForExport } from "@/features/dashboard/queries/orders";

/** Every order the list's current filters match, as a CSV file, in the list's order. */
export async function GET(request: Request) {
  const params = parseOrderParams(searchParamsOf(new URL(request.url).searchParams));
  return csvDownload("orders", async (db, sandboxId, now) =>
    ordersCsv(await ordersForExport(db, sandboxId, params, now)),
  );
}
