import { COLUMN, HEADING, SECTION } from "./styles";

const OPTIONS = [
  { price: "$49", what: "The lid, with a USB-C cable." },
  {
    price: "$64",
    what: "The lid and two wide-mouth jars, so there's always a clean jar to move your starter into.",
  },
];

/** The two ways to buy it, side by side in one panel. */
export function Price() {
  return (
    <section id="price" aria-labelledby="price-heading" className={`${COLUMN} ${SECTION}`}>
      <h2 id="price-heading" className={HEADING}>
        What it costs
      </h2>
      <ul className="mt-10 grid rounded-[28px] bg-lv-glass p-6 sm:p-8 md:grid-cols-2">
        {OPTIONS.map((option, index) => (
          <li
            key={option.price}
            className={
              index === 0
                ? "md:pr-8"
                : "mt-6 border-t border-lv-rye/20 pt-6 md:mt-0 md:border-t-0 md:border-l md:pt-0 md:pl-8"
            }
          >
            <p className="font-lv-display text-[48px] leading-none">{option.price}</p>
            <p className="mt-3 max-w-[26rem] text-pretty">{option.what}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
