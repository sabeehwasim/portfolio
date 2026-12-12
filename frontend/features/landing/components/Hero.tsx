import { RiseForecast } from "./RiseForecast";
import { BUTTON, COLUMN } from "./styles";

/** The promise in one line, and the forecast beside it that shows the promise working. */
export function Hero() {
  return (
    <section
      aria-labelledby="leavenly-title"
      className={`${COLUMN} grid gap-14 pt-8 pb-14 sm:pt-12 sm:pb-20 lg:grid-cols-[minmax(0,1fr)_minmax(0,30rem)] lg:items-center lg:gap-16`}
    >
      <div>
        <h1
          id="leavenly-title"
          className="font-lv-display text-[40px] leading-[1.06] tracking-[-0.015em] text-balance sm:text-[52px] lg:text-[60px]"
        >
          Bake when your starter peaks, not when you guess.
        </h1>
        <p className="mt-6 max-w-[33rem] text-[19px] leading-[1.5] text-pretty sm:text-[21px]">
          Leavenly is a lid for your starter jar. It watches the rise and tells your phone the moment it peaks.
        </p>
        <a href="#waitlist" className={`${BUTTON} mt-9 inline-flex h-12 px-7`}>
          Join the waitlist
        </a>
        <p className="mt-3 text-[15px] text-lv-rye/75">$49. The first batch ships in April 2027.</p>
      </div>
      <RiseForecast />
    </section>
  );
}
