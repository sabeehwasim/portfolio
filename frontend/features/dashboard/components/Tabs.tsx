"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

const TABS = [
  { label: "Today", href: "/dashboard/demo" },
  { label: "Orders", href: "/dashboard/demo/orders" },
  { label: "Inventory", href: "/dashboard/demo/inventory" },
  { label: "Reports", href: "/dashboard/demo/reports" },
];

/** Today matches only itself; the other tabs also cover the pages under them, such as one order. */
function isCurrent(pathname: string, href: string): boolean {
  if (pathname === href) return true;
  return href !== "/dashboard/demo" && pathname.startsWith(`${href}/`);
}

/** The demo's sections. On phones they get a row of their own and scroll sideways. */
export function Tabs({ ordersBadge }: { ordersBadge?: ReactNode }) {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Dashboard"
      className="order-last -mx-5 w-[calc(100%+2.5rem)] overflow-x-auto border-t border-dw-line px-2 [scrollbar-width:none] md:order-none md:mx-0 md:h-full md:w-auto md:overflow-visible md:border-t-0 md:px-0"
    >
      <ul className="flex gap-1 md:h-full">
        {TABS.map((tab) => {
          const current = isCurrent(pathname, tab.href);
          return (
            <li key={tab.href} className="md:h-full">
              <Link
                href={tab.href}
                aria-current={current ? "page" : undefined}
                className={`flex h-11 items-center gap-[7px] border-b-2 px-3 whitespace-nowrap md:h-full ${
                  current
                    ? "border-dw-ink font-bold text-dw-ink"
                    : "border-transparent font-medium text-dw-muted hover:text-dw-ink"
                }`}
              >
                {tab.label}
                {tab.label === "Orders" && ordersBadge}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
