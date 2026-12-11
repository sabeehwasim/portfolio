import { type ReactNode, useId } from "react";
import { formatMoney } from "../copy";
import type { FieldChange, ImportPreview as Preview } from "../csv/import";
import { Swatch } from "./Swatch";

const head = "px-3 py-2 text-left text-xs font-semibold whitespace-nowrap text-dw-muted";
const cell = "px-3 py-2 whitespace-nowrap";
const rowHead = "py-2 pr-3 pl-5 text-left font-normal";

/**
 * What applying a file would do, in up to three tables: the changes (before and after), the new products, and the
 * rows that can't be used, with their row numbers and reasons. Rows that change nothing are only counted. Each
 * table scrolls sideways inside its panel on a phone.
 */
export function ImportPreview({ preview }: { preview: Preview }) {
  const { changes, newProducts, unchanged, errors } = preview;
  return (
    <div className="flex flex-col gap-4">
      {changes.length > 0 && (
        <PreviewTable title="Changes" note={count(changes.length, "product")}>
          <thead>
            <tr>
              <th scope="col" className={`${head} pl-5`}>
                Product
              </th>
              <th scope="col" className={head}>
                SKU
              </th>
              <th scope="col" className={`${head} text-right`}>
                Stock
              </th>
              <th scope="col" className={`${head} text-right`}>
                Reorder point
              </th>
              <th scope="col" className={`${head} pr-5 text-right`}>
                Price
              </th>
            </tr>
          </thead>
          <tbody>
            {changes.map((change) => (
              <tr key={change.productId} className="border-t border-dw-line">
                <th scope="row" className={rowHead}>
                  <span className="font-semibold">{change.name}</span>
                  <span className="block text-xs text-dw-muted">{change.variant}</span>
                </th>
                <td className={`${cell} tracking-wide text-dw-muted`}>{change.sku}</td>
                <td className={`${cell} text-right tabular-nums`}>
                  <BeforeAfter change={change.fields.find((field) => field.field === "stock")} />
                </td>
                <td className={`${cell} text-right tabular-nums`}>
                  <BeforeAfter change={change.fields.find((field) => field.field === "reorderPoint")} />
                </td>
                <td className={`${cell} pr-5 text-right tabular-nums`}>
                  <BeforeAfter change={change.fields.find((field) => field.field === "priceCents")} money />
                </td>
              </tr>
            ))}
          </tbody>
        </PreviewTable>
      )}

      {newProducts.length > 0 && (
        <PreviewTable title="New products" note={count(newProducts.length, "product")}>
          <thead>
            <tr>
              <th scope="col" className={`${head} pl-5`}>
                Product
              </th>
              <th scope="col" className={head}>
                SKU
              </th>
              <th scope="col" className={head}>
                Category
              </th>
              <th scope="col" className={`${head} text-right`}>
                Price
              </th>
              <th scope="col" className={`${head} text-right`}>
                Stock
              </th>
              <th scope="col" className={`${head} pr-5 text-right`}>
                Reorder point
              </th>
            </tr>
          </thead>
          <tbody>
            {newProducts.map((product) => (
              <tr key={product.sku} className="border-t border-dw-line">
                <th scope="row" className={rowHead}>
                  <span className="flex items-center gap-3">
                    <Swatch colour={product.colour} size="large" />
                    <span>
                      <span className="block font-semibold">{product.name}</span>
                      <span className="block text-xs text-dw-muted">{product.variant}</span>
                    </span>
                  </span>
                </th>
                <td className={`${cell} tracking-wide text-dw-muted`}>{product.sku}</td>
                <td className={cell}>{product.category}</td>
                <td className={`${cell} text-right tabular-nums`}>{formatMoney(product.priceCents)}</td>
                <td className={`${cell} text-right tabular-nums`}>{product.stock}</td>
                <td className={`${cell} pr-5 text-right tabular-nums`}>{product.reorderPoint}</td>
              </tr>
            ))}
          </tbody>
        </PreviewTable>
      )}

      {unchanged > 0 && (
        <p className="rounded-[14px] border border-dw-line bg-dw-surface px-5 py-3.5 font-semibold">
          {unchanged === 1 ? "1 row unchanged" : `${unchanged} rows unchanged`}
        </p>
      )}

      {errors.length > 0 && (
        <PreviewTable title="Errors" note="These rows are left out.">
          <thead>
            <tr>
              <th scope="col" className={`${head} w-16 pl-5`}>
                Row
              </th>
              <th scope="col" className={`${head} pr-5`}>
                Reason
              </th>
            </tr>
          </thead>
          <tbody>
            {errors.map((error) => (
              <tr key={error.row} className="border-t border-dw-line">
                <td className={`${cell} pl-5 font-semibold tabular-nums`}>{error.row}</td>
                <td className="py-2 pr-5 pl-3 [overflow-wrap:anywhere]">{error.reason}</td>
              </tr>
            ))}
          </tbody>
        </PreviewTable>
      )}
    </div>
  );
}

function count(n: number, noun: string): string {
  return `${n} ${n === 1 ? noun : `${noun}s`}`;
}

/** A panel with a heading that names its table. */
function PreviewTable({ title, note, children }: { title: string; note: string; children: ReactNode }) {
  const titleId = useId();
  return (
    <section aria-labelledby={titleId} className="rounded-[14px] border border-dw-line bg-dw-surface pt-3.5">
      <div className="mb-2 flex flex-wrap items-baseline gap-x-2 px-5">
        <h3 id={titleId} className="text-[17px] font-bold">
          {title}
        </h3>
        <p className="text-[13px] text-dw-muted">{note}</p>
      </div>
      {/* Relative, so screen-reader-only text in the far columns scrolls with the table instead of widening the page. */}
      <div className="relative overflow-x-auto">
        <table aria-labelledby={titleId} className="w-full min-w-[560px] border-collapse text-[13px]">
          {children}
        </table>
      </div>
    </section>
  );
}

/** "9 → 240", read out as "9 to 240"; a dash, read out as "No change", for a number the file leaves alone. */
function BeforeAfter({ change, money = false }: { change: FieldChange | undefined; money?: boolean }) {
  if (!change) {
    return (
      <>
        <span aria-hidden="true" className="text-dw-muted">
          –
        </span>
        <span className="sr-only">No change</span>
      </>
    );
  }
  const show = (value: number) => (money ? formatMoney(value) : String(value));
  return (
    <>
      <span className="text-dw-muted">{show(change.before)}</span> <span aria-hidden="true">→</span>
      <span className="sr-only">to</span> <span className="font-bold">{show(change.after)}</span>
    </>
  );
}
