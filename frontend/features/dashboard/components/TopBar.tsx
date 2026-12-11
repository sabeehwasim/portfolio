import Link from "next/link";
import { unstable_rethrow } from "next/navigation";
import { type ReactNode, Suspense } from "react";
import { getDemoContext } from "../demo-session";
import { Tabs } from "./Tabs";
import { ToPackBadge } from "./ToPackBadge";
import { TopSearch } from "./TopSearch";

/**
 * The Dotwell bar under the demo bar. Until the visitor has a live copy there is nothing to open: logo only.
 * The Orders badge needs its own query, so it fills in after the bar rather than holding it back.
 */
export async function TopBar() {
  if (!(await hasLiveCopy())) return <TopBarFrame />;
  return (
    <TopBarFrame>
      <Tabs
        ordersBadge={
          <Suspense fallback={null}>
            <ToPackBadge />
          </Suspense>
        }
      />
      <TopSearch />
      <ImportLink />
    </TopBarFrame>
  );
}

/**
 * Whether the visitor has a copy to work in. The bar sits in the layout, outside the demo's error page, so when the
 * database can't say it shows its logo alone and leaves the explaining to the page below it.
 */
async function hasLiveCopy(): Promise<boolean> {
  try {
    return (await getDemoContext()).session.state === "live";
  } catch (error) {
    unstable_rethrow(error);
    console.error("Dashboard demo: the top bar couldn't look up the copy", error);
    return false;
  }
}

/**
 * The bar and its logo, shared with the loading placeholder so the bar doesn't move when it fills in. Everything
 * fits on one row from 1024px; below that the tabs take a row of their own (see Tabs).
 */
export function TopBarFrame({ children }: { children?: ReactNode }) {
  return (
    <header className="border-b border-dw-line bg-dw-surface">
      <div className="mx-auto flex max-w-[1280px] flex-wrap items-center gap-x-3 px-5 md:gap-x-7 md:px-8 lg:h-[59px] lg:flex-nowrap xl:px-15">
        <Link
          href="/dashboard/demo"
          className="flex h-14 shrink-0 items-center gap-2.5 text-lg font-extrabold tracking-[-0.01em] lg:h-auto"
        >
          <span aria-hidden="true" className="grid size-7 place-items-center rounded-[7px] bg-dw-ink">
            <span className="size-[9px] rounded-full bg-dw-mark" />
          </span>
          Dotwell
        </Link>
        {children}
      </div>
    </header>
  );
}

/** On phones the button keeps its name for screen readers but shows only an icon, so the search has room. */
function ImportLink() {
  return (
    <Link
      href="/dashboard/demo/inventory/import"
      className="flex h-9 shrink-0 items-center gap-2 rounded-lg bg-dw-ink px-2.5 text-[13px] font-semibold text-white hover:bg-dw-ink/85 sm:px-3.5"
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 16 16"
        className="size-4 sm:hidden"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M8 10.5V2.5M4.75 5.75 8 2.5l3.25 3.25M2.5 10v2.25c0 .7.55 1.25 1.25 1.25h8.5c.7 0 1.25-.55 1.25-1.25V10" />
      </svg>
      <span className="sr-only sm:not-sr-only">Import CSV</span>
    </Link>
  );
}
