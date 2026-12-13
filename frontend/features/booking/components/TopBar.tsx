"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { FernlowMark } from "@/components/demo/FernlowMark";
import { SentEmailsLink } from "./SentEmailsLink";
import { ViewAs } from "./ViewAs";

/**
 * Fernlow's bar under the demo bar: the logo, the "View as" switch and Sent emails. Until the visitor has a live copy
 * there is nothing to switch between: logo only.
 */
export function TopBarView({ live, freshEmails }: { live: boolean; freshEmails: number }) {
  const pathname = usePathname();
  if (!live) return <TopBarFrame />;
  const onEmails = pathname === "/booking/demo/emails" || pathname.startsWith("/booking/demo/emails/");
  return (
    <TopBarFrame>
      <ViewAs pathname={pathname} />
      <SentEmailsLink fresh={freshEmails} current={onEmails} />
    </TopBarFrame>
  );
}

/** The bar and its logo, shared with the loading placeholder so the bar doesn't move when it fills in. */
export function TopBarFrame({ children }: { children?: ReactNode }) {
  return (
    <header className="border-b border-fl-line bg-fl-surface">
      <div className="mx-auto flex h-[60px] max-w-[1280px] items-center gap-3 px-4 sm:gap-6 sm:px-8 xl:px-15">
        <Link href="/booking/demo" className="flex shrink-0 items-center gap-2.5 text-[17px] font-extrabold tracking-[-0.01em]">
          <FernlowMark />
          <span className="sr-only sm:not-sr-only">Fernlow</span>
        </Link>
        <div className="ml-auto flex items-center gap-1.5 sm:gap-4">{children}</div>
      </div>
    </header>
  );
}
