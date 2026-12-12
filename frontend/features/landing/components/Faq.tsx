import { COLUMN, HEADING, SECTION } from "./styles";

const QUESTIONS = [
  {
    question: "Does it fit my jar?",
    answer:
      "It fits regular-mouth (70\u00a0mm) and wide-mouth (86\u00a0mm) jars. If yours is another size, choose Something else on the waitlist form: it tells us which sizes to make next.",
  },
  {
    question: "Do I need the app?",
    answer:
      "Only for the notification. The free app for iPhone and Android pairs with the lid over Bluetooth, with no account. Without it, the lid's light still glows yellow at the peak.",
  },
  {
    question: "How does it know it's the peak?",
    answer:
      "It measures the starter's height once a minute. When the starter stops climbing and starts to settle, it has peaked. That's when it's most active, and the best time to bake or feed it.",
  },
  {
    question: "Can it go in the fridge?",
    answer:
      "Yes. Leave it on the jar between bakes. Below 10\u00a0°C it stops measuring to save its battery, and it starts again when the jar comes out.",
  },
  {
    question: "Is the waitlist a pre-order?",
    answer:
      "No. Joining is free and doesn't commit you to anything. People on the list get the first chance to order when the batch is ready.",
  },
  {
    question: "When does it ship?",
    answer: "The first batch ships in April 2027. It's a small batch, so lids go out in waitlist order.",
  },
];

/** Six questions as native disclosure widgets: they open with a click, a tap or the keyboard, and need no script. */
export function Faq() {
  return (
    <section
      id="faq"
      aria-labelledby="faq-heading"
      className={`${COLUMN} ${SECTION} grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] lg:gap-16`}
    >
      <h2 id="faq-heading" className={HEADING}>
        Questions
      </h2>
      <div className="border-t border-lv-rye/20">
        {QUESTIONS.map(({ question, answer }) => (
          <details key={question} className="group border-b border-lv-rye/20">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-6 py-5 font-semibold [&::-webkit-details-marker]:hidden">
              {question}
              <svg
                viewBox="0 0 16 16"
                aria-hidden
                className="size-4 shrink-0 fill-none stroke-current transition-transform group-open:rotate-45"
              >
                <path d="M8 2.5v11M2.5 8h11" strokeWidth="1.8" strokeLinecap="round" />
              </svg>
            </summary>
            <p className="max-w-[60ch] pb-6 text-pretty">{answer}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
