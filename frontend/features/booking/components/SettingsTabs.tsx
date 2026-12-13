"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { label: "Services", href: "/booking/demo/settings", covers: "/booking/demo/settings/services" },
  { label: "Staff", href: "/booking/demo/settings/staff", covers: "/booking/demo/settings/staff" },
  { label: "Opening hours", href: "/booking/demo/settings/hours", covers: "/booking/demo/settings/hours" },
] as const;

/** The three settings tabs, each its own page. The current one is marked by more than colour. */
export function SettingsTabs() {
  return <TabsFrame pathname={usePathname()} />;
}

/** The tabs before the address is known (while the page is prerendered): none marked yet. */
export function TabsFrame({ pathname = null }: { pathname?: string | null }) {
  return (
    <nav aria-label="Settings" className="overflow-x-auto border-b border-fl-line">
      <ul className="flex gap-1">
        {TABS.map((tab) => {
          const current =
            pathname !== null &&
            (pathname === tab.href || pathname === tab.covers || pathname.startsWith(`${tab.covers}/`));
          return (
            <li key={tab.href}>
              <Link
                href={tab.href}
                aria-current={current ? "page" : undefined}
                className={`-mb-px flex h-11 items-center border-b-[3px] px-3.5 whitespace-nowrap ${
                  current ? "border-fl-fern font-bold text-fl-ink" : "border-transparent font-medium text-fl-muted hover:text-fl-ink"
                }`}
              >
                {tab.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
