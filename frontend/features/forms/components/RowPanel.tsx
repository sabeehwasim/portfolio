import { type MouseEvent, useEffect, useRef } from "react";
import type { ReturnState } from "../actions";
import { HEADER } from "../request";

type Saved = Extract<ReturnState, { status: "saved" }>;

const COLUMNS = ["A", "B", "C", "D", "E", "F", "G", "H"];
// Gridlines drawn by each cell's right and bottom edge; the frame around the grid draws the top and left.
const GRID = "border-r border-b border-dw-line";
const ROW_NUMBER = `${GRID} bg-dw-page px-2 py-1.5 text-center text-[12px] font-medium tabular-nums text-dw-muted`;
const CELL = `${GRID} px-2.5 py-1.5 whitespace-nowrap`;

function hiddenRows(count: number): string {
  // Earlier rows, not other people's: a visitor's own earlier requests are among them.
  return count === 1 ? "1 earlier row is hidden" : `${count} earlier rows are hidden`;
}

/** Whether the chat got the message, and when (UTC, like the sheet's own timestamps). */
function chatLine({ mode, alert }: Saved): string {
  const chat = mode === "live" ? "Team chat" : "Test chat";
  if (alert.sent) return `${chat}: sent at ${alert.at.slice(11, 16)} UTC`;
  const why = alert.reason === "timeout" ? "the chat didn't answer in time" : "the message didn't go through";
  return `Row saved. ${chat}: not sent, ${why}.`;
}

/**
 * What a saved request did: the sheet's header and the visitor's own row at its real number, with the rows other
 * people sent counted but never shown, then the chat message and whether it went.
 */
export function RowPanel({ saved, againHref, onAgain }: { saved: Saved; againHref: string; onAgain: () => void }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus();
  }, []);

  // A plain click starts a fresh form in place; without JavaScript, or with a modified click, the link loads one.
  function startOver(event: MouseEvent<HTMLAnchorElement>) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    onAgain();
  }

  const sheet = saved.mode === "live" ? "the Returns sheet" : "the test sheet";
  const { alert } = saved;

  return (
    <section className="rounded-[14px] border border-dw-line bg-dw-surface p-5 sm:p-6">
      <h2 ref={heading} tabIndex={-1} className="flex items-start gap-2.5 text-[19px] leading-snug font-bold">
        <svg viewBox="0 0 20 20" aria-hidden className="mt-[0.2em] size-5 shrink-0 text-dw-ok">
          <circle cx="10" cy="10" r="10" className="fill-current" />
          <path d="m5.8 10.3 2.7 2.7 5.7-5.9" className="fill-none stroke-white" strokeWidth="2" strokeLinecap="round" />
        </svg>
        <span>
          Return {saved.reference} is in {sheet}, row {saved.row}
        </span>
      </h2>

      <div
        role="region"
        aria-label="Your row in the sheet"
        tabIndex={0}
        className="mt-4 overflow-x-auto rounded-lg border-t border-l border-dw-line"
      >
        <table className="min-w-full border-separate border-spacing-0 text-left text-[13px]">
          <caption className="sr-only">The sheet&apos;s header and your row</caption>
          <thead>
            <tr aria-hidden>
              <td className={`${ROW_NUMBER} w-11`} />
              {COLUMNS.map((letter) => (
                <td key={letter} className={`${ROW_NUMBER} font-normal`}>
                  {letter}
                </td>
              ))}
            </tr>
            <tr>
              <th scope="col" aria-label="Row" className={ROW_NUMBER}>
                1
              </th>
              {HEADER.map((name) => (
                <th key={name} scope="col" className={`${CELL} font-semibold`}>
                  {name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {saved.hidden > 0 && (
              <tr>
                <td aria-hidden className={ROW_NUMBER}>
                  ⋮
                </td>
                <td colSpan={HEADER.length} className={`${CELL} text-dw-muted italic`}>
                  {hiddenRows(saved.hidden)}
                </td>
              </tr>
            )}
            <tr>
              <th scope="row" className={`${GRID} bg-dw-mark px-2 py-1.5 text-center text-[12px] font-bold tabular-nums`}>
                {saved.row}
              </th>
              {saved.cells.map((cell, index) => (
                <td key={HEADER[index]} className={`${CELL} bg-dw-mark/30`}>
                  {cell}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>

      <div className="mt-5">
        <p className={`font-semibold ${alert.sent ? "" : "text-dw-danger"}`}>{chatLine(saved)}</p>
        <p className="mt-2 max-w-[72ch] rounded-lg border-l-[3px] border-dw-ink/60 bg-dw-page px-3.5 py-2.5 text-[14px]">
          {alert.text}
        </p>
      </div>

      <a
        href={againHref}
        onClick={startOver}
        className="mt-6 inline-block rounded-lg bg-dw-ink px-4 py-2 font-semibold text-white hover:bg-dw-ink/85"
      >
        Send another request
      </a>
    </section>
  );
}
