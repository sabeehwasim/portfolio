import Link from "next/link";
import type { ReactNode } from "react";

/** A white panel with a heading row: the title, a note on what's listed (if anything is), and a link to the full list. */
export function Panel({
  title,
  note,
  href,
  linkText,
  children,
}: {
  title: string;
  note?: string;
  href: string;
  linkText: string;
  children: ReactNode;
}) {
  return (
    <section className="rounded-[14px] border border-dw-line bg-dw-surface px-5 pt-4 pb-1.5">
      <div className="mb-1 flex flex-wrap items-baseline gap-x-2">
        <h2 className="text-[17px] font-bold">{title}</h2>
        {note && <p className="text-[13px] text-dw-muted">{note}</p>}
        <Link href={href} className="ml-auto text-[13px] font-bold text-dw-link underline-offset-4 hover:underline">
          {linkText}
        </Link>
      </div>
      {children}
    </section>
  );
}

/** What a panel's list says when it has nothing in it. */
export function EmptyRow({ children }: { children: ReactNode }) {
  return <p className="border-t border-dw-line py-6 text-dw-muted">{children}</p>;
}
