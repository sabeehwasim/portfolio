"use client";

import { useEffect, useReducer, useRef, useState } from "react";
import { DOWNLOAD_FAILED, RunError, downloadRun, startRun } from "../api";
import { ALL_BOOKS, findCategory } from "../categories";
import { exportRunOf, initialRunState, progressLine, runReducer } from "../run-state";
import { saveFile } from "../save";
import type { RunInput } from "../types";
import { BooksTable } from "./BooksTable";
import { RequestLog } from "./RequestLog";
import { RunForm } from "./RunForm";
import { RunProgress } from "./RunProgress";
import { type FileFormat, RunSummary } from "./RunSummary";

/** The page's clock, read as a run starts, goes and ends: never while rendering. */
const clock = () => performance.now();

/**
 * The scraper, run from the page: pick what to collect, watch each request and each book come in, then download the
 * rows. Stop keeps what has arrived and hangs up, as leaving the page does.
 */
export function ScraperDemo() {
  const [state, dispatch] = useReducer(runReducer, initialRunState);
  const [choice, setChoice] = useState<RunInput>({ category: "travel_2", pages: 1, details: true });
  const [now, setNow] = useState(0);
  const [saving, setSaving] = useState<FileFormat | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const startedRef = useRef(0);
  const running = state.phase === "running";

  // The clock for the progress line, while a run is on.
  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => setNow(clock()), 100);
    return () => window.clearInterval(timer);
  }, [running]);

  // Leaving the page stops the run.
  useEffect(() => {
    const runs = abortRef;
    return () => runs.current?.abort();
  }, []);

  async function run() {
    const category = findCategory(choice.category) ?? ALL_BOOKS;
    const abort = new AbortController();
    const startedMs = clock();
    abortRef.current = abort;
    startedRef.current = startedMs;
    setNow(startedMs);
    setDownloadError(null);
    dispatch({
      type: "start",
      category,
      pages: choice.pages,
      details: choice.details,
      startedAt: new Date().toISOString(),
      startedMs,
    });
    try {
      const events = await startRun({ ...choice, category: category.slug }, abort.signal);
      let ended = false;
      for await (const event of events) {
        if (abort.signal.aborted) return;
        if (event.type === "done") {
          ended = true;
          stopClock();
        }
        dispatch({ type: "event", event });
      }
      // A stream that closes before its summary was cut off somewhere on the way.
      if (!ended && !abort.signal.aborted) dispatch({ type: "fail", reason: "dropped", seconds: stopClock() });
    } catch (error) {
      if (abort.signal.aborted) return;
      dispatch(
        error instanceof RunError
          ? { type: "fail", reason: "refused", message: error.message }
          : { type: "fail", reason: "dropped", seconds: stopClock() },
      );
    }
  }

  function stop() {
    abortRef.current?.abort();
    dispatch({ type: "stop", seconds: stopClock() });
  }

  /**
   * The progress line's last reading: the time the visitor waited, which for a run from the cache is far more than
   * the few milliseconds the service counts (the Run sheet keeps the service's count).
   */
  function stopClock(): number {
    const at = clock();
    setNow(at);
    return (at - startedRef.current) / 1000;
  }

  async function download(format: FileFormat) {
    const exported = exportRunOf(state);
    if (!exported) return;
    setSaving(format);
    setDownloadError(null);
    try {
      const file = await downloadRun(format, exported, state.rows);
      saveFile(file.blob, file.name);
    } catch (error) {
      setDownloadError(error instanceof RunError ? error.message : DOWNLOAD_FAILED);
    } finally {
      setSaving(null);
    }
  }

  const seconds = Math.max(0, (now - state.startedMs) / 1000);
  // A run that finished on its own fills the bar, even when the shop listed fewer books than its count said.
  const done =
    state.phase === "finished" && state.outcome === null ? 1 : state.expected > 0 ? state.rows.length / state.expected : 0;
  // Refused, or cut off before anything came back: there's nothing to show but why.
  const onlyOutcome = state.phase === "finished" && state.log.length === 0 && state.rows.length === 0;

  return (
    <>
      <div className="mt-8 overflow-hidden rounded-lg bg-surface shadow-[0_10px_30px_rgba(24,33,43,0.14)]">
        <RunForm choice={choice} running={running} onChange={setChoice} onRun={run} onStop={stop} />
        {state.phase !== "idle" && (
          <div className="border-t border-ink/10 bg-tint px-5 pt-5 pb-6 sm:px-6">
            {onlyOutcome ? (
              <p className="font-bold text-pretty">{state.outcome}</p>
            ) : (
              <>
                <RunProgress line={progressLine(state, seconds)} done={done} />
                {state.outcome && <p className="mt-4 font-bold text-pretty">{state.outcome}</p>}
                <RequestLog lines={state.log} />
              </>
            )}
          </div>
        )}
      </div>

      <p role="status" className="sr-only">
        {state.announcement}
      </p>

      {state.summary && (
        <RunSummary
          summary={state.summary}
          notes={state.notes}
          saving={saving}
          error={downloadError}
          onDownload={download}
        />
      )}
      {state.rows.length > 0 ? (
        <div className={state.summary ? "mt-4" : "mt-8"}>
          <BooksTable rows={state.rows} indexes={state.indexes} />
        </div>
      ) : (
        <p className="mt-8 rounded-lg border-2 border-dashed border-ink/15 px-5 py-12 text-center text-muted">
          {"Each book shows up here as it's collected."}
        </p>
      )}
    </>
  );
}
