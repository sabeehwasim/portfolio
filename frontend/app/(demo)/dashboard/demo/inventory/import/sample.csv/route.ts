import { SAMPLE_FILENAME, SAMPLE_IMPORT_CSV } from "@/features/dashboard/csv/sample";

/** The sample import file, to open in a spreadsheet, change and import. The same for everyone, so it is static. */
export function GET() {
  return new Response(SAMPLE_IMPORT_CSV, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${SAMPLE_FILENAME}"`,
    },
  });
}
