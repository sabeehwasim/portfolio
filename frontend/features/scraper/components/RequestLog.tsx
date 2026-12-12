import type { LogLine } from "../run-state";

/**
 * The latest requests, newest first, read like a browser's network panel: the answer's status, the page asked for,
 * and what came of it. It isn't a live region (a line a moment is too much to hear); the polite status says each
 * finished page instead. On a phone the result drops under the path, and only the latest 4 show.
 */
export function RequestLog({ lines }: { lines: LogLine[] }) {
  if (lines.length === 0) return null;
  return (
    <ol aria-label="Requests" className="mt-4 border-b border-ink/10 text-sm max-sm:[&>li:nth-child(n+5)]:hidden">
      {lines.map((line) =>
        line.kind === "request" ? (
          <li
            key={line.id}
            className="grid grid-cols-[2.75rem_minmax(0,1fr)] gap-x-3 border-t border-ink/10 py-2 sm:grid-cols-[2.75rem_minmax(0,1fr)_auto] sm:items-baseline"
          >
            <span className={`font-bold tabular-nums ${line.failed ? "text-error" : ""}`}>
              {/* No answer has no status; the result says so in words. */}
              {line.status === 0 ? <span aria-hidden="true">–</span> : line.status}
            </span>
            <span className="font-mono text-[13px] [overflow-wrap:anywhere]">{line.path}</span>
            <span
              className={`col-start-2 sm:col-start-auto sm:text-right ${line.failed ? "font-bold text-error" : "text-muted"}`}
            >
              {line.result}
            </span>
          </li>
        ) : (
          <li key={line.id} className="border-t border-ink/10 py-2 pl-[3.5rem] text-pretty">
            {line.message}
          </li>
        ),
      )}
    </ol>
  );
}
