/**
 * What the server sends in place of the board: four quiet columns the size of the sample board's, so the page
 * doesn't jump when the visitor's own board arrives. Without JavaScript it says what's needed.
 */
export function BoardSkeleton() {
  return (
    <div className="mt-4">
      <p className="sr-only">Loading the board…</p>
      <noscript>
        <p className="mb-4 rounded-[10px] border border-dw-line bg-dw-surface px-4 py-3 font-semibold">
          The board runs in the browser. Turn on JavaScript to use it.
        </p>
      </noscript>
      <div aria-hidden="true" className="-mx-5 flex gap-3 overflow-hidden px-5 pb-4 md:mx-0 md:px-0">
        {[3, 4, 2, 3].map((cards, column) => (
          <div key={column} className="w-[17rem] shrink-0 rounded-[14px] border border-dw-line bg-dw-line/45 p-2">
            <div className="flex h-9 items-center px-2 pb-1.5">
              <div className="h-3.5 w-20 rounded-full bg-dw-line" />
            </div>
            <div className="flex flex-col gap-2">
              {Array.from({ length: cards }, (_, card) => (
                <div key={card} className="h-[4.75rem] rounded-[10px] border border-dw-line bg-dw-surface/70" />
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
