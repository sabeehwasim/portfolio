/**
 * Stock against the reorder point as a short bar: full at the reorder point. Decorative, since the count and
 * the days left are written beside it; red when the product sells out within 3 days.
 */
export function StockMeter({ stock, reorderPoint, hot }: { stock: number; reorderPoint: number; hot: boolean }) {
  const filled = reorderPoint > 0 ? Math.min(1, Math.max(0, stock / reorderPoint)) : 1;
  return (
    <span aria-hidden="true" className="mt-[5px] block h-1.5 overflow-hidden rounded-[3px] bg-dw-page">
      <span
        className={`block h-full rounded-[3px] ${hot ? "bg-dw-danger" : "bg-dw-ink"}`}
        style={{ width: `${filled * 100}%` }}
      />
    </span>
  );
}
