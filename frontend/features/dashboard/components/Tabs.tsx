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

/**
 * The demo's sections. Below 1024px they get a row of their own, edge to edge under the logo, and scroll sideways
 * on phones too narrow for all four. Each tab's text lines up with the logo above it.
 */
export function Tabs({ ordersBadge }: { ordersBadge?: ReactNode }) {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Dashboard"
      className="order-last -mx-5 w-[calc(100%+2.5rem)] overflow-x-auto border-t border-dw-line px-2 [scrollbar-width:none] md:-mx-8 md:w-[calc(100%+4rem)] md:px-5 lg:order-none lg:mx-0 lg:h-full lg:w-auto lg:overflow-visible lg:border-t-0 lg:px-0"
    >
      <ul className="flex gap-1 lg:h-full">
        {TABS.map((tab) => {
          const current = isCurrent(pathname, tab.href);
          return (
            <li key={tab.href} className="lg:h-full">
              <Link
                href={tab.href}
                aria-current={current ? "page" : undefined}
                className={`flex h-11 items-center gap-[7px] border-b-2 px-3 whitespace-nowrap lg:h-full ${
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
