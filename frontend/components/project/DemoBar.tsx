import Link from "next/link";
import { type Project, codeUrl } from "@/lib/projects";
import { SITE } from "@/lib/site";

/** Slim bar above every demo: a way back, a reminder that the data is made up, and the code. */
export function DemoBar({ project }: { project: Project }) {
  return (
    <div className="bg-ink text-desk">
      <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center gap-x-5 gap-y-1 px-5 py-2 text-sm sm:px-8">
        <Link href="/" className="font-bold underline-offset-4 hover:underline">
          Back to portfolio
        </Link>
        <p className="order-last basis-full text-xs text-desk/80 sm:order-none sm:basis-auto sm:flex-1">
          {SITE.demoNote}
        </p>
        <a
          href={codeUrl(project)}
          target="_blank"
          rel="noopener noreferrer"
          className="ml-auto font-medium underline underline-offset-4 sm:ml-0"
        >
          View code
        </a>
      </div>
    </div>
  );
}
