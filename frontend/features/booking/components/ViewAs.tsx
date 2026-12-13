import Link from "next/link";

const VIEWS = [
  { label: "Customer", short: "Customer", href: "/booking/demo", covers: ["/booking/demo/bookings"] },
  { label: "Staff", short: "Staff", href: "/booking/demo/calendar", covers: [] },
  { label: "Admin", short: "Admin", href: "/booking/demo/settings", covers: [] },
] as const;

/** Whether `pathname` is in the view: the customer view is the booking steps and one booking's pages. */
function isCurrent(pathname: string, view: (typeof VIEWS)[number]): boolean {
  if (pathname === view.href) return true;
  if (view.href !== "/booking/demo" && pathname.startsWith(`${view.href}/`)) return true;
  return view.covers.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

/**
 * The switch between the demo's three sides. The current one is raised on a white pill and set in bold, not only
 * coloured, and carries `aria-current`.
 */
export function ViewAs({ pathname }: { pathname: string }) {
  return (
    <nav aria-label="View as" className="flex items-center gap-2.5">
      <span aria-hidden="true" className="hidden text-[13px] font-medium text-fl-muted md:inline">
        View as
      </span>
      <ul className="flex rounded-full bg-fl-page p-1 ring-1 ring-fl-line">
        {VIEWS.map((view) => {
          const current = isCurrent(pathname, view);
          return (
            <li key={view.href}>
              <Link
                href={view.href}
                aria-current={current ? "page" : undefined}
                className={`flex h-8 items-center rounded-full px-3 text-[13px] sm:px-3.5 ${
                  current
                    ? "bg-fl-surface font-bold text-fl-ink shadow-[0_1px_2px_rgb(19_32_26/0.12)] ring-1 ring-fl-line"
                    : "font-medium text-fl-muted hover:text-fl-ink"
                }`}
              >
                {view.short}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
