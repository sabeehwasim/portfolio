import { LeavenlyMark } from "./LeavenlyMark";
import { BUTTON, COLUMN } from "./styles";

const SECTIONS = [
  { label: "How it works", href: "#how-it-works" },
  { label: "Details", href: "#details" },
  { label: "FAQ", href: "#faq" },
];

/** Leavenly's header. It doesn't stick, so on phones the hero's own button is the way to the form. */
export function SiteHeader() {
  return (
    <header className={`${COLUMN} flex items-center gap-8 py-5`}>
      <p className="flex items-center gap-2.5 font-lv-display text-[22px] leading-none">
        <LeavenlyMark className="size-8" />
        Leavenly
      </p>
      <nav aria-label="Sections" className="ml-auto hidden md:block">
        <ul className="flex gap-7 font-medium">
          {SECTIONS.map((section) => (
            <li key={section.href}>
              <a href={section.href} className="underline-offset-4 hover:underline">
                {section.label}
              </a>
            </li>
          ))}
        </ul>
      </nav>
      <a href="#waitlist" className={`${BUTTON} ml-auto hidden h-11 px-5 text-[16px] sm:inline-flex md:ml-0`}>
        Join the waitlist
      </a>
    </header>
  );
}
