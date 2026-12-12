import type { Book } from "../types";

const money = new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" });
const NONE = "–";

/**
 * The books collected so far, in listing order, as the downloaded file will have them. The table scrolls sideways in
 * its own frame, so a phone never scrolls the page itself.
 */
export function BooksTable({ rows, indexes }: { rows: Book[]; indexes: number[] }) {
  const cell = "px-3 py-2.5 align-top";
  return (
    <div
      role="region"
      aria-label="Collected books"
      tabIndex={0}
      className="overflow-x-auto rounded-lg bg-surface shadow-[0_10px_30px_rgba(24,33,43,0.14)]"
    >
      <table className="w-full min-w-[46rem] text-left text-sm">
        <caption className="sr-only">Collected books, in the shop&apos;s order. Each title opens its page in a new tab.</caption>
        <thead className="border-b border-ink/15 text-[13px] text-muted">
          <tr>
            <th scope="col" className="py-3 pr-3 pl-5 text-right font-bold">
              <span aria-hidden="true">#</span>
              <span className="sr-only">Number</span>
            </th>
            <th scope="col" className="px-3 py-3 font-bold">Title</th>
            <th scope="col" className="px-3 py-3 font-bold">Category</th>
            <th scope="col" className="px-3 py-3 text-right font-bold">Price</th>
            <th scope="col" className="px-3 py-3 font-bold">Rating</th>
            <th scope="col" className="px-3 py-3 text-right font-bold">Stock</th>
            <th scope="col" className="py-3 pr-5 pl-3 font-bold">Code</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((book, i) => (
            <tr key={indexes[i]} className="border-t border-ink/10 first:border-t-0">
              <td className={`${cell} pl-5 text-right text-muted tabular-nums`}>{indexes[i]}</td>
              <th scope="row" className={`${cell} max-w-80 font-medium`}>
                <a
                  href={book.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline decoration-ink/30 underline-offset-[3px] hover:decoration-action"
                >
                  {book.title}
                </a>
              </th>
              <td className={cell}>{book.category ?? NONE}</td>
              <td className={`${cell} text-right whitespace-nowrap tabular-nums`}>
                {book.price === null ? NONE : money.format(book.price)}
              </td>
              <td className={cell}>
                <Rating rating={book.rating} />
              </td>
              <td className={`${cell} text-right whitespace-nowrap tabular-nums`}>{stock(book)}</td>
              <td className={`${cell} pr-5 font-mono text-[13px]`}>{book.upc ?? NONE}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** The count from the book's own page; without it, what the listing says. */
function stock(book: Book): string {
  if (book.stock !== null) return String(book.stock);
  if (book.inStock === null) return NONE;
  return book.inStock ? "In stock" : "Out of stock";
}

/** The shop's star rating: five stars, the first `rating` filled. */
function Rating({ rating }: { rating: number | null }) {
  if (rating === null) return <>{NONE}</>;
  return (
    <span role="img" aria-label={`${rating} out of 5`} className="inline-flex gap-px text-ink">
      {[1, 2, 3, 4, 5].map((star) => (
        <svg key={star} aria-hidden="true" viewBox="0 0 16 16" className={`size-3.5 ${star <= rating ? "" : "text-ink/20"}`}>
          <path
            fill="currentColor"
            d="M8 1.2l2.02 4.36 4.78.55-3.54 3.25.95 4.72L8 11.7l-4.21 2.38.95-4.72L1.2 6.11l4.78-.55Z"
          />
        </svg>
      ))}
    </span>
  );
}
