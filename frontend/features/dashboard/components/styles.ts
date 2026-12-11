import type { OrderStatus } from "@/db/schema/order-statuses";

/** Each status's dot, shown beside its name: the colour repeats the word and never replaces it. */
export const STATUS_DOTS: Record<OrderStatus, string> = {
  to_pack: "bg-dw-mark shadow-[inset_0_0_0_1px_rgb(17_20_24/0.45)]",
  packed: "bg-dw-link",
  shipped: "bg-dw-link/40",
  delivered: "bg-dw-ok",
  refunded: "bg-dw-danger",
};

/** A change's colour. The words say up or down; the colour repeats it, and a flat or unknown change stays muted. */
export function changeTone(pct: number | null): string {
  if (pct === null || pct === 0) return "text-dw-muted";
  return pct > 0 ? "font-semibold text-dw-ok" : "font-semibold text-dw-danger";
}

/** The filled button for the one main action in a dialog or step, such as Restock or Apply. */
export const inkButton =
  "rounded-lg bg-dw-ink px-4 py-2 font-semibold whitespace-nowrap text-white enabled:hover:bg-dw-ink/85 disabled:cursor-progress disabled:opacity-60";

/** The outlined button for row actions and the reset: an ink border that fills with ink on hover. */
export const outlineButton =
  "rounded-lg border-[1.5px] border-dw-ink px-3 py-1.5 text-xs font-bold whitespace-nowrap enabled:hover:bg-dw-ink enabled:hover:text-white disabled:cursor-progress disabled:opacity-60";
