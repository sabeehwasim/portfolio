"use client";

import { type MouseEvent, type ReactNode, useRef, useState } from "react";
import { useReport } from "./Feedback";

/** Saves a fetched file under its name, as a download the browser handles like any other. */
export function saveFile(file: Blob, name: string): void {
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  // A moment later: some browsers read the file only after the click has returned.
  window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
}

/** The file name a download's Content-Disposition gives, if it gives one. */
function filenameOf(response: Response): string | null {
  return /filename="([^"]+)"/.exec(response.headers.get("Content-Disposition") ?? "")?.[1] ?? null;
}

/**
 * "Export CSV": a link to the export that fetches it in place, so a refusal shows the usual message on the page
 * (busy, or the expired notice) instead of leaving the dashboard for a bare text page. While the file is on its way
 * the link reads "Exporting…", which also explains why another click does nothing. A click meant for a new tab or
 * window is left to the browser, which then gets the route's plain answer.
 */
export function ExportLink({
  href,
  className,
  children,
  save = saveFile,
}: {
  href: string;
  className?: string;
  children: ReactNode;
  save?: (file: Blob, name: string) => void;
}) {
  const report = useReport();
  const sending = useRef(false);
  const [busy, setBusy] = useState(false);

  async function download(event: MouseEvent<HTMLAnchorElement>) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    try {
      // Unfollowed, so a copy that has gone shows as the route's redirect to the start card, not as that page.
      const response = await fetch(href, { redirect: "manual", cache: "no-store" });
      if (response.type === "opaqueredirect") report({ status: "expired" });
      else if (!response.ok) report({ status: "busy" });
      else save(await response.blob(), filenameOf(response) ?? "dotwell-export.csv");
    } catch {
      report({ status: "busy" });
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  return (
    <a href={href} onClick={download} className={className} aria-busy={busy || undefined}>
      {busy ? "Exporting…" : children}
    </a>
  );
}
