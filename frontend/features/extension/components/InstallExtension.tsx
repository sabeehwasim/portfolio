import Link from "next/link";
import { downloadSize } from "@/lib/downloads";

/** The extension's folder zipped, made by `npm run downloads`. */
const DOWNLOAD = "/downloads/table-export.zip";

/** How to install Table Export from the download, on the Chrome extension's overview page. */
export function InstallExtension() {
  return (
    <section aria-labelledby="install" className="mt-10 max-w-[72ch]">
      <h2 id="install" className="text-lg font-extrabold tracking-tight">
        Install it
      </h2>
      <a
        href={DOWNLOAD}
        download
        className="mt-4 inline-block rounded-md bg-action px-4 py-2.5 text-sm font-bold text-white"
      >
        Download Table Export ({downloadSize(DOWNLOAD)})
      </a>
      {/* Chrome draws list numbers with tabular figures, which this font spaces out ("1 ."). */}
      <ol className="mt-5 list-decimal space-y-1 pl-5 leading-relaxed text-ink/85 marker:normal-nums">
        <li>Unzip the file.</li>
        <li>
          In Chrome, open <code className="rounded bg-tint px-1 py-0.5 text-[0.92em]">chrome://extensions</code>.
        </li>
        <li>Turn on Developer mode, at the top right.</li>
        <li>
          Choose Load unpacked and pick the <span className="whitespace-nowrap">table-export</span> folder.
        </li>
        <li>Pin Table Export from the puzzle-piece menu, so its button stays in the toolbar.</li>
      </ol>
      <p className="mt-4 leading-relaxed text-ink/85">
        Keep Developer mode on: Chrome turns unpacked extensions off without it.
      </p>
      <p className="mt-2 leading-relaxed text-ink/85">
        It reads a page only when you press its button, and sends nothing anywhere.
      </p>
      <p className="mt-4">
        <Link href="/chrome-extension/sample" className="font-medium underline underline-offset-4">
          Try it on a sample price list
        </Link>
      </p>
    </section>
  );
}
