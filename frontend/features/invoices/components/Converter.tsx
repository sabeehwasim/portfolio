"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { inkButton } from "@/features/dashboard/components/styles";
import { BUSY_MESSAGE, ConvertError, convertInvoices } from "../api";
import { summaryParts } from "../copy";
import { saveWorkbook } from "../download";
import { checkFiles } from "../files";
import { loadSamples, SAMPLE_INVOICES } from "../samples";
import type { ConvertResponse } from "../types";
import { Results } from "./Results";
import { UploadPanel, type Working } from "./UploadPanel";

type Phase = { name: "ready" } | ({ name: "working" } & Working) | { name: "done"; response: ConvertResponse };

const SLOW_AFTER_MS = 3_000;

/** The converter: the upload panel until something has been read, then the results. */
export function Converter() {
  const [phase, setPhase] = useState<Phase>({ name: "ready" });
  const [error, setError] = useState<string | null>(null);
  const [slow, setSlow] = useState(false);
  // Set at once, before React re-renders the button as disabled, so a double press sends one request.
  const busy = useRef(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const samplesButton = useRef<HTMLButtonElement>(null);
  // The control to focus once the upload panel is back and enabled: after "Start over", which removes the button
  // that had focus, the file button; after a failure, the control that started the conversion, which the browser
  // took focus from while it was disabled.
  const focusWhenReady = useRef<Working["via"] | null>(null);

  useEffect(() => {
    if (phase.name !== "ready" || !focusWhenReady.current) return;
    (focusWhenReady.current === "samples" ? samplesButton : fileInput).current?.focus();
    focusWhenReady.current = null;
  }, [phase]);

  const focusSummary = useCallback((heading: HTMLHeadingElement | null) => heading?.focus(), []);

  async function convert(working: Working, files: () => Promise<File[]>) {
    if (busy.current) return;
    busy.current = true;
    setError(null);
    setPhase({ name: "working", ...working });
    const timer = setTimeout(() => setSlow(true), SLOW_AFTER_MS);
    try {
      setPhase({ name: "done", response: await convertInvoices(await files()) });
    } catch (reason) {
      setError(reason instanceof ConvertError ? reason.message : BUSY_MESSAGE);
      focusWhenReady.current = working.via;
      setPhase({ name: "ready" });
    } finally {
      clearTimeout(timer);
      setSlow(false);
      busy.current = false;
    }
  }

  function chooseFiles(files: File[]) {
    if (busy.current) return;
    const check = checkFiles(files);
    if (!check.ok) {
      setError(check.message);
      return;
    }
    void convert({ count: files.length, via: "files" }, async () => files);
  }

  function startOver() {
    focusWhenReady.current = "files";
    setPhase({ name: "ready" });
  }

  const done = phase.name === "done" ? phase.response : null;
  const summary = done ? summaryParts(done.summary) : null;

  return (
    <div className="mt-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between [&:has(h2)]:mb-4">
        {/* Not a live region: the summary takes focus when it arrives, which announces it once. */}
        <div>
          {summary && (
            <h2 ref={focusSummary} tabIndex={-1} className="text-xl font-bold tracking-[-0.01em] focus:outline-none">
              <span className="dw-highlight px-0.5">{summary.count}</span>
              {summary.detail && `: ${summary.detail}`}
            </h2>
          )}
        </div>
        {done && (
          <div className="flex flex-col gap-2 sm:flex-row">
            <button type="button" onClick={() => saveWorkbook(done.excel)} className={inkButton}>
              Download Excel
            </button>
            <button
              type="button"
              onClick={startOver}
              className="rounded-lg border-[1.5px] border-dw-ink px-4 py-2 font-semibold whitespace-nowrap hover:bg-dw-ink hover:text-white"
            >
              Start over
            </button>
          </div>
        )}
      </div>

      {done ? (
        <Results invoices={done.invoices} />
      ) : (
        <UploadPanel
          working={phase.name === "working" ? { count: phase.count, via: phase.via } : null}
          slow={slow}
          inputRef={fileInput}
          samplesRef={samplesButton}
          onFiles={chooseFiles}
          onSamples={() => void convert({ count: SAMPLE_INVOICES.length, via: "samples" }, () => loadSamples())}
        />
      )}

      {error && (
        <p role="alert" className="mt-3 font-semibold text-dw-danger">
          {error}
        </p>
      )}
    </div>
  );
}
