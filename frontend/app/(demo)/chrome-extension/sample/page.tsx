import type { ReactNode } from "react";
import { DotwellMark } from "@/components/demo/DotwellMark";

/** Dotwell's spring prices: money, percentages, codes that must stay text, a footnote and a discontinued line. */
const PRICES = [
  ["007", "Fountain pen, teal", "Box of 10", "£12.00", "£7.80", "35%", "−£0.20"],
  ["DW-0042", "Pencil, HB", "Box of 12", "£1.20", "£0.78", "35%", "£0.05"],
  ["DW-0107", "Ink cartridges, blue", "Pack of 6", "£3.50", "£2.10", "40%", "£0.00"],
  ["DW-0215", "Notebook, A5 dotted", "Pack of 5", "£6.50", "£4.23", "35%", "£0.30"],
  ["DW-0230", "Notebook, A4 lined", "Pack of 5", "£7.95", "£5.17", "35%", "£0.30"],
  ["DW-0318", "Sticky notes, yellow", "Pack of 12", "£4.80", "£3.00", "37.5%", "−£0.10"],
  ["DW-0402", "Highlighter set", "Set of 4", "£3.99", "£2.59", "35%", "£0.00"],
  ["DW-0519", "Brass paper clips", "Tin of 100", "£2.75", "£1.65", "40%", "£0.15"],
  ["DW-0633", "Desk ruler, 30 cm", "Single", "£1.85", "£1.20", "35%", "£0.00"],
  ["DW-0874", "Copier paper, A4", "Pallet of 200 reams", "£1,240.00", "£868.00", "30%", "£12.00"],
];
const DISCONTINUED = ["DW-0099", "Rollerball, black", "Box of 10", "£9.00", "£5.85", "35%", "Discontinued"];
const PRICE_COLUMNS = ["Code", "Product", "Pack", "Unit price", "Trade price", "Margin", "Price change"];
const MONEY_FROM = 3;

const cell = "border-b border-dw-line px-3 py-2 align-top";
const headerCell = `${cell} bg-dw-page text-left font-semibold`;
const rowHeaderCell = `${cell} text-left font-semibold`;

/** A table that scrolls sideways on a narrow screen, and can then be scrolled from the keyboard. */
function Scroller({ labelledBy, children }: { labelledBy: string; children: ReactNode }) {
  return (
    <div
      role="region"
      aria-labelledby={labelledBy}
      tabIndex={0}
      className="overflow-x-auto rounded-xl border border-dw-line bg-dw-surface focus-visible:outline-dw-link"
    >
      {children}
    </div>
  );
}

const captionClass = "px-3 pt-4 pb-3 text-left text-lg font-semibold";

export default function ExtensionSamplePage() {
  return (
    <div className="flex flex-col gap-10 text-sm tabular-nums">
      <header className="flex flex-col gap-3">
        <p className="flex items-center gap-2 font-semibold">
          <DotwellMark />
          Dotwell
        </p>
        <h1 className="text-3xl font-bold tracking-tight">Dotwell wholesale price list</h1>
        <p className="max-w-2xl text-base text-dw-muted">
          Trade prices for shops that stock Dotwell, from 1 March 2027. This is a sample page for trying the Table
          Export extension: press its button in Chrome&apos;s toolbar.
        </p>
      </header>

      <section className="flex flex-col gap-3">
        <Scroller labelledBy="prices-caption">
          <table className="w-full min-w-[720px] border-collapse">
            <caption id="prices-caption" className={captionClass}>
              Wholesale prices, spring 2027
            </caption>
            <thead>
              <tr>
                {PRICE_COLUMNS.map((name, i) => (
                  <th key={name} scope="col" className={`${headerCell} ${i >= MONEY_FROM ? "text-right" : ""}`}>
                    {name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {PRICES.map((row) => (
                <tr key={row[0]}>
                  {row.map((value, i) => (
                    <td key={i} className={`${cell} ${i >= MONEY_FROM ? "text-right" : ""}`}>
                      {value}
                      {row[0] === "007" && i === 1 ? (
                        <sup>
                          <a href="#note-1" className="text-dw-link underline">
                            [1]
                          </a>
                        </sup>
                      ) : null}
                    </td>
                  ))}
                </tr>
              ))}
              <tr hidden>
                {DISCONTINUED.map((value, i) => (
                  <td key={i} className={cell}>
                    {value}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </Scroller>
        <p id="note-1" className="text-dw-muted">
          [1] Teal comes in boxes of 10 until the summer range arrives in June.
        </p>
      </section>

      <section>
        <Scroller labelledBy="delivery-caption">
          <table className="w-full min-w-[640px] border-collapse">
            <caption id="delivery-caption" className={captionClass}>
              Delivery charges
            </caption>
            <thead>
              <tr>
                <th rowSpan={2} scope="col" className={headerCell}>
                  Region
                </th>
                <th rowSpan={2} scope="col" className={headerCell}>
                  Zone
                </th>
                <th colSpan={2} scope="colgroup" className={`${headerCell} text-center`}>
                  Standard, 2 to 3 days
                </th>
                <th colSpan={2} scope="colgroup" className={`${headerCell} text-center`}>
                  Next day
                </th>
              </tr>
              <tr>
                {["Up to 5 kg", "Over 5 kg", "Up to 5 kg", "Over 5 kg"].map((name, i) => (
                  <th key={i} scope="col" className={`${headerCell} text-right`}>
                    {name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr>
                <th rowSpan={2} scope="rowgroup" className={rowHeaderCell}>
                  UK mainland
                </th>
                <td className={cell}>England and Wales</td>
                <td className={`${cell} text-right`}>£4.95</td>
                <td className={`${cell} text-right`}>£9.95</td>
                <td className={`${cell} text-right`}>£8.95</td>
                <td className={`${cell} text-right`}>£14.95</td>
              </tr>
              <tr>
                <td className={cell}>Scotland</td>
                <td className={`${cell} text-right`}>£5.95</td>
                <td className={`${cell} text-right`}>£11.95</td>
                <td className={`${cell} text-right`}>£10.95</td>
                <td className={`${cell} text-right`}>£17.95</td>
              </tr>
              <tr>
                <th rowSpan={2} scope="rowgroup" className={rowHeaderCell}>
                  Islands
                </th>
                <td className={cell}>Northern Ireland</td>
                <td className={`${cell} text-right`}>£7.95</td>
                <td className={`${cell} text-right`}>£14.95</td>
                <td rowSpan={2} colSpan={2} className={`${cell} text-center text-dw-muted`}>
                  Not available
                </td>
              </tr>
              <tr>
                <td className={cell}>Channel Islands</td>
                <td className={`${cell} text-right`}>£9.95</td>
                <td className={`${cell} text-right`}>£19.95</td>
              </tr>
            </tbody>
          </table>
        </Scroller>
      </section>

      <section className="flex flex-col gap-3">
        <h2 id="minimum-order" className="text-lg font-semibold">
          Minimum order
        </h2>
        <div className="max-w-md rounded-xl border border-dw-line bg-dw-surface">
          <table className="w-full border-collapse">
            <thead>
              <tr>
                <th scope="col" className={headerCell}>
                  Order value
                </th>
                <th scope="col" className={`${headerCell} text-right`}>
                  Discount
                </th>
              </tr>
            </thead>
            <tbody>
              {[["Under £100", "None"], ["£100 to £499", "5%"], ["£500 and over", "10%"]].map(([value, discount]) => (
                <tr key={value}>
                  <td className={cell}>{value}</td>
                  <td className={`${cell} text-right`}>{discount}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
