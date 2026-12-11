import type { ConvertSummary, InvoiceStatus } from "./types";

export const STATUS_LABEL: Record<InvoiceStatus, string> = {
  read: "Read",
  check: "Check",
  partly_read: "Partly read",
  not_read: "Not read",
};

export const STARTING_UP = "The converter is starting up. The first run can take up to 15 seconds.";
export const SAMPLES_FAILED = "The sample invoices didn't load. Try again in a minute.";

/** "6 invoices: 5 read, 1 to check", naming only the statuses that occur. */
export function summaryText(summary: ConvertSummary): string {
  const { count, detail } = summaryParts(summary);
  return detail ? `${count}: ${detail}` : count;
}

/** The summary's two halves, so the screen can mark the count: "6 invoices" and "5 read, 1 to check". */
export function summaryParts(summary: ConvertSummary): { count: string; detail: string } {
  const total = summary.read + summary.check + summary.partlyRead + summary.notRead;
  const parts = (
    [
      [summary.read, "read"],
      [summary.check, "to check"],
      [summary.partlyRead, "partly read"],
      [summary.notRead, "not read"],
    ] as const
  )
    .filter(([count]) => count > 0)
    .map(([count, words]) => `${count} ${words}`);
  return { count: `${total} ${total === 1 ? "invoice" : "invoices"}`, detail: parts.join(", ") };
}

/** What the pressed button says while the converter works: "Reading 6 invoices…". */
export function readingLabel(count: number): string {
  return `Reading ${count} ${count === 1 ? "invoice" : "invoices"}…`;
}
