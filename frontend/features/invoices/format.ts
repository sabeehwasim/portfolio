const NOTHING = "—";

const DATE = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/** An amount as the invoice printed it, with its currency's sign; a unit price keeps any extra decimals. */
export function formatMoney(amount: string | null, currency: string | null): string {
  if (amount === null) return NOTHING;
  const value = Number(amount);
  if (!Number.isFinite(value)) return amount;
  const digits = { minimumFractionDigits: 2, maximumFractionDigits: Math.max(2, amount.split(".")[1]?.length ?? 0) };
  if (!currency) return new Intl.NumberFormat("en-US", digits).format(value);
  try {
    return new Intl.NumberFormat("en-US", { ...digits, style: "currency", currency }).format(value);
  } catch {
    return `${new Intl.NumberFormat("en-US", digits).format(value)} ${currency}`;
  }
}

/** An ISO date as "1 Dec 2026". The date is the invoice's own day, so no time zone moves it. */
export function formatDate(iso: string | null): string {
  if (!iso) return NOTHING;
  const date = new Date(`${iso}T00:00:00Z`);
  return Number.isNaN(date.getTime()) ? iso : DATE.format(date);
}

/** A file size, rounded up, so a size over a limit never reads as the limit itself. */
export function formatSize(bytes: number): string {
  const megabyte = 1024 * 1024;
  if (bytes >= megabyte) return `${(Math.ceil((bytes * 10) / megabyte) / 10).toFixed(1)} MB`;
  return `${Math.max(1, Math.ceil(bytes / 1024))} KB`;
}
