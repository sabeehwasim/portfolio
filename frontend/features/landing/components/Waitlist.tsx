import { COLUMN, HEADING, SECTION } from "./styles";
import { WaitlistForm } from "./WaitlistForm";

/** The waitlist: why it asks what it asks, and the form in a jar-glass panel. */
export function Waitlist() {
  return (
    <section
      id="waitlist"
      aria-labelledby="waitlist-heading"
      className={`${COLUMN} ${SECTION} grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,36rem)] lg:gap-16`}
    >
      <div>
        <h2 id="waitlist-heading" className={HEADING}>
          Join the waitlist
        </h2>
        <p className="mt-4 max-w-[30rem] text-pretty">
          Tell us your jar and how often you bake. It helps us decide how many lids of each size to make for the
          first batch.
        </p>
      </div>
      <div className="rounded-[28px] bg-lv-glass p-6 sm:p-8">
        <WaitlistForm />
      </div>
    </section>
  );
}
