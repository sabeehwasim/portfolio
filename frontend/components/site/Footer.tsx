import { SITE } from "@/lib/site";

export function Footer() {
  return (
    <footer className="mt-auto bg-ink text-desk">
      <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-6 text-sm sm:px-8">
        <p>
          {SITE.name}, {SITE.role.toLowerCase()}
        </p>
        <div className="flex items-center gap-5">
          <a href={SITE.githubUrl} target="_blank" rel="noopener noreferrer" className="underline-offset-4 hover:underline">
            GitHub
          </a>
          <a
            href={SITE.upworkUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-md bg-surface px-3 py-2 font-bold text-ink"
          >
            Hire me on Upwork
          </a>
        </div>
      </div>
    </footer>
  );
}
