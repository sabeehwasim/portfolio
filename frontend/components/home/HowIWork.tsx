const HABITS = [
  {
    title: "Written updates",
    text: "Short progress notes while I work, so you always know where things stand.",
  },
  {
    title: "Small jobs welcome",
    text: "Fixes, one-off scripts and urgent changes, not just big builds.",
  },
  {
    title: "You test it first",
    text: "You get a working link to try before the job is marked done.",
  },
];

export function HowIWork() {
  return (
    <section id="how-i-work" className="scroll-mt-6">
      <div className="mx-auto grid w-full max-w-6xl gap-6 px-5 py-12 sm:px-8 sm:py-16 md:grid-cols-[1fr_2fr]">
        <h2 className="text-2xl font-extrabold tracking-tight">How I work</h2>
        <ul className="grid gap-5 sm:grid-cols-3">
          {HABITS.map((habit) => (
            <li key={habit.title}>
              <h3 className="font-bold">{habit.title}</h3>
              <p className="mt-1 text-sm leading-relaxed text-ink/80">{habit.text}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
