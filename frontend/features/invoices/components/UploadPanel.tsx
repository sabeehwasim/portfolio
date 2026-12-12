"use client";

import { type DragEvent, type Ref, useState } from "react";
import { inkButton } from "@/features/dashboard/components/styles";
import { readingLabel, STARTING_UP } from "../copy";
import { SAMPLE_INVOICES, SAMPLES_PATH } from "../samples";

export type Working = { count: number; via: "samples" | "files" };

type Props = {
  working: Working | null;
  slow: boolean;
  onFiles: (files: File[]) => void;
  onSamples: () => void;
  inputRef: Ref<HTMLInputElement>;
  samplesRef: Ref<HTMLButtonElement>;
};

/** Where invoices come in: dropped or chosen PDFs, or the six samples. */
export function UploadPanel({ working, slow, onFiles, onSamples, inputRef, samplesRef }: Props) {
  const [dragging, setDragging] = useState(false);
  const busy = working !== null;

  function holdsFiles(event: DragEvent) {
    return Array.from(event.dataTransfer.types).includes("Files");
  }

  return (
    <section
      aria-label="Upload invoices"
      className="max-w-4xl rounded-[14px] border border-dw-line bg-dw-surface p-4 sm:p-6"
    >
      <div className="flex flex-col gap-5 md:flex-row">
        <div
          data-dropzone
          data-dragging={dragging}
          onDragOver={(event) => {
            if (!holdsFiles(event)) return;
            event.preventDefault();
            event.dataTransfer.dropEffect = busy ? "none" : "copy";
            setDragging(!busy);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(event) => {
            if (!holdsFiles(event)) return;
            event.preventDefault();
            setDragging(false);
            if (!busy) onFiles(Array.from(event.dataTransfer.files));
          }}
          className="flex flex-1 flex-col items-start gap-3 rounded-xl border-2 border-dashed border-dw-line px-5 py-6 transition-colors data-[dragging=true]:border-dw-link data-[dragging=true]:bg-dw-link/5 sm:px-6"
        >
          <p className="text-[15px] font-semibold">Drop PDF invoices here, or</p>
          <input
            ref={inputRef}
            id="invoice-files"
            type="file"
            multiple
            accept=".pdf,application/pdf"
            disabled={busy}
            className="peer sr-only"
            onChange={(event) => {
              const files = Array.from(event.target.files ?? []);
              // Cleared, so choosing the same files again still counts as a change.
              event.target.value = "";
              if (files.length > 0) onFiles(files);
            }}
          />
          <label
            htmlFor="invoice-files"
            className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg border-[1.5px] border-dw-ink px-4 py-2 font-semibold whitespace-nowrap peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-action peer-enabled:hover:bg-dw-ink peer-enabled:hover:text-white peer-disabled:cursor-progress peer-disabled:opacity-60 sm:w-auto"
          >
            {working?.via === "files" && <Spinner />}
            {working?.via === "files" ? readingLabel(working.count) : "Choose PDF files"}
          </label>
          <p className="text-[13px] text-dw-muted">Up to 10 files, 4 MB in total.</p>
        </div>

        <div className="flex flex-col gap-3 md:w-72 md:justify-center">
          <button
            ref={samplesRef}
            type="button"
            onClick={onSamples}
            disabled={busy}
            className={`${inkButton} inline-flex w-full items-center justify-center gap-2`}
          >
            {working?.via === "samples" && <Spinner />}
            {working?.via === "samples" ? readingLabel(working.count) : "Use the 6 sample invoices"}
          </button>
          <details className="group text-[13px]">
            <summary className="w-fit cursor-pointer font-semibold text-dw-link underline-offset-4 hover:underline">
              See the sample PDFs
            </summary>
            <ul className="mt-2 space-y-1.5">
              {SAMPLE_INVOICES.map((sample) => (
                <li key={sample.file}>
                  <a
                    href={`${SAMPLES_PATH}/${sample.file}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-dw-link underline underline-offset-4"
                  >
                    {sample.supplier}: {sample.number} (PDF)
                  </a>
                </li>
              ))}
            </ul>
          </details>
        </div>
      </div>
      {/* Always in the page, so screen readers announce the note when it appears. */}
      <p role="status" className="text-[13px] text-dw-muted [&:not(:empty)]:mt-4">
        {slow ? STARTING_UP : null}
      </p>
    </section>
  );
}

function Spinner() {
  return (
    <svg aria-hidden="true" viewBox="0 0 16 16" className="size-4 motion-safe:animate-spin" fill="none">
      <circle cx="8" cy="8" r="6" stroke="currentColor" strokeOpacity="0.3" strokeWidth="2" />
      <path d="M14 8a6 6 0 0 0-6-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}
