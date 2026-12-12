import { COLUMN, HEADING, SECTION } from "./styles";

const DETAILS = [
  ["Jars", "Regular-mouth (70\u00a0mm) and wide-mouth (86\u00a0mm) jars."],
  ["Battery", "About six months on a charge. It charges over USB-C."],
  ["Phone", "Pairs over Bluetooth with the free app for iPhone and Android. There's no account to make."],
  ["Cleaning", "The silicone seal lifts out for the dishwasher. Wipe the lid with a damp cloth."],
] as const;

/** What the lid fits and how it runs, as a definition list. */
export function Details() {
  return (
    <section
      id="details"
      aria-labelledby="details-heading"
      className={`${COLUMN} ${SECTION} grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] lg:gap-16`}
    >
      <h2 id="details-heading" className={HEADING}>
        The details
      </h2>
      <dl className="grid gap-x-12 gap-y-9 sm:grid-cols-2">
        {DETAILS.map(([term, description]) => (
          <div key={term}>
            <dt className="font-lv-display text-[21px] leading-tight">{term}</dt>
            <dd className="mt-2 text-pretty">{description}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
