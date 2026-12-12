export type FileFormat = "xlsx" | "csv";

/**
 * What the run brought, and the two files to take it away in. While one file is being made, both buttons wait (they
 * stay focusable, so a keyboard user's place isn't lost); a file that fails says so in an alert.
 */
export function RunSummary({
  summary,
  notes,
  saving,
  error,
  onDownload,
}: {
  summary: string;
  notes: string[];
  saving: FileFormat | null;
  error: string | null;
  onDownload: (format: FileFormat) => void;
}) {
  const button = "rounded-md px-4 py-2.5 text-sm font-bold aria-disabled:cursor-progress aria-disabled:opacity-70";
  const busy = saving !== null;
  return (
    <div className="mt-8">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <p className="text-lg font-bold">{summary}</p>
        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            aria-disabled={busy || undefined}
            onClick={() => !busy && onDownload("xlsx")}
            className={`${button} bg-action text-white`}
          >
            Download Excel
          </button>
          <button
            type="button"
            aria-disabled={busy || undefined}
            onClick={() => !busy && onDownload("csv")}
            className={`${button} bg-surface text-ink shadow-[inset_0_0_0_1.5px_rgba(24,33,43,0.3)]`}
          >
            Download CSV
          </button>
        </div>
      </div>
      {error && (
        <p role="alert" className="mt-3 text-sm font-bold text-error">
          {error}
        </p>
      )}
      {notes.length > 0 && (
        <ul className="mt-3 space-y-1 text-sm text-muted">
          {notes.map((note, index) => (
            // Two notes can read the same, so the place keeps them apart.
            <li key={`${index}-${note}`}>{note}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
