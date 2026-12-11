import Link from "next/link";
import type { ReactNode } from "react";

const step = "rounded-lg border-[1.5px] px-3 py-1.5 text-xs font-bold whitespace-nowrap";

/**
 * Which rows are showing, and the pages either side. `href(page)` gives a page's address, so the filters stay.
 * At either end the step that leads nowhere stays in place, dimmed, and isn't a link.
 */
export function Pagination({
  page,
  pageCount,
  pageSize,
  total,
  href,
}: {
  page: number;
  pageCount: number;
  pageSize: number;
  total: number;
  href: (page: number) => string;
}) {
  const first = (page - 1) * pageSize + 1;
  const last = Math.min(page * pageSize, total);
  return (
    <nav aria-label="Pages" className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-dw-line px-5 py-3">
      <p className="text-[13px] text-dw-muted">{`${first}–${last} of ${total}`}</p>
      <div className="ml-auto flex items-center gap-3">
        <Step to={page > 1 ? href(page - 1) : null} rel="prev" label="Previous page">
          Previous
        </Step>
        <p className="text-[13px] font-semibold">{`Page ${page} of ${pageCount}`}</p>
        <Step to={page < pageCount ? href(page + 1) : null} rel="next" label="Next page">
          Next
        </Step>
      </div>
    </nav>
  );
}

function Step({ to, rel, label, children }: { to: string | null; rel: string; label: string; children: ReactNode }) {
  if (!to) {
    return <span className={`${step} border-dw-line text-dw-muted`}>{children}</span>;
  }
  return (
    <Link href={to} rel={rel} aria-label={label} className={`${step} border-dw-ink hover:bg-dw-ink hover:text-white`}>
      {children}
    </Link>
  );
}
