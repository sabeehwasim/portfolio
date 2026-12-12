import { COLUMN, HEADING, SECTION } from "./styles";

// One bake at the forecast's opening settings (1:1:1 at 22 °C peaks in 5 h 30 min), so each step has a time.
const STEPS = [
  {
    time: "8:00\u00a0am",
    title: "Feed it and close the lid",
    text: "Feed your starter the way you always do, then put Leavenly on the jar in place of its lid.",
  },
  {
    time: "8:01\u00a0am",
    title: "It measures the rise",
    text: "Once a minute, a light sensor in the lid checks how far the starter has climbed, so you can leave the kitchen.",
  },
  {
    time: "1:30\u00a0pm",
    title: "Your phone tells you it peaked",
    text: "When the starter stops climbing, your phone buzzes and the lid glows yellow. Bake now, or feed it again.",
  },
];

/** The three steps of one bake, on a line from feeding to the peak. */
export function HowItWorks() {
  return (
    <section id="how-it-works" aria-labelledby="how-it-works-heading" className={`${COLUMN} ${SECTION}`}>
      <h2 id="how-it-works-heading" className={HEADING}>
        How it works
      </h2>
      <p className="mt-4 max-w-[36rem] text-pretty">
        One 1:1:1 feed in a 22{"\u00a0"}°C kitchen, from the jar to your phone.
      </p>
      <ol className="mt-12 grid gap-10 md:grid-cols-3 md:gap-8">
        {STEPS.map((step, index) => (
          <li
            key={step.time}
            className="relative border-l-2 border-lv-rye/15 pl-6 md:border-t-2 md:border-l-0 md:pt-7 md:pl-0 md:pr-4"
          >
            {/* The line's marks: the last one is the peak, in the lid light's yellow. */}
            <span
              aria-hidden
              className={`absolute top-1.5 -left-[7px] size-3 rounded-full md:-top-[7px] md:left-0 ${
                index === STEPS.length - 1 ? "bg-lv-peak ring-2 ring-lv-rye" : "bg-lv-rye"
              }`}
            />
            <p className="font-lv-display text-[21px] leading-tight">{step.time}</p>
            <h3 className="mt-2 font-semibold">{step.title}</h3>
            <p className="mt-2 text-pretty">{step.text}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
