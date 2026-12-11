import Link from "next/link";

/** A filtered list with nothing in it: what happened, and the way back to everything. */
export function EmptyState({ message, clearHref }: { message: string; clearHref: string }) {
  return (
    <div className="border-t border-dw-line px-5 py-14 text-center">
      <p className="text-[15px] font-semibold">{message}</p>
      <Link
        href={clearHref}
        className="mt-2 inline-block text-[13px] font-bold text-dw-link underline underline-offset-4"
      >
        Clear filters
      </Link>
    </div>
  );
}
