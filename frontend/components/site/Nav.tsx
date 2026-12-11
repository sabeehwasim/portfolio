import Link from "next/link";
import { SITE } from "@/lib/site";

export function Nav() {
  return (
    <header className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-3 px-5 pt-6 sm:px-8">
      <Link href="/" className="text-[15px] font-extrabold tracking-tight">
        {SITE.name}
      </Link>
      <nav aria-label="Main" className="flex items-center gap-4 text-sm text-ink/80 sm:gap-5">
        <Link href="/#projects" className="hover:text-ink">
          Projects
        </Link>
        <Link href="/#how-i-work" className="hover:text-ink">
          How I work
        </Link>
        <a
          href={SITE.upworkUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="rounded-md border-[1.5px] border-ink px-3 py-1.5 font-medium text-ink transition-colors hover:bg-ink hover:text-desk"
        >
          Hire me on Upwork
        </a>
      </nav>
    </header>
  );
}
