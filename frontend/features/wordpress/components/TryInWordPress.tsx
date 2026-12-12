"use client";

import { useEffect, useRef, useState } from "react";

/**
 * The plugin's demo WordPress site, which runs in WordPress Playground, and the plugin's download. Nothing loads
 * from Playground until the button is pressed: the site is a large download and comes from another company's
 * servers.
 */
export function TryInWordPress({
  playground,
  download,
}: {
  /** The Playground link that starts the demo site, from `playgroundUrl`. */
  playground: string;
  /** The plugin's zip and its size for the link, such as "73 KB". */
  download: { href: string; size: string };
}) {
  const [started, setStarted] = useState(false);
  const frame = useRef<HTMLIFrameElement>(null);

  // The button that started the site is gone, so the keyboard goes to the site.
  useEffect(() => {
    if (started) frame.current?.focus();
  }, [started]);

  return (
    <section id="try" aria-labelledby="try-heading" className="mt-10 scroll-mt-6">
      <div className="max-w-[72ch]">
        <h2 id="try-heading" className="text-lg font-extrabold tracking-tight">
          Try it in WordPress
        </h2>
        <p className="mt-2 leading-relaxed text-ink/85">
          A real WordPress site with the plugin installed starts in your browser. It downloads about 15 MB, and
          anything you change stays on your device.
        </p>
        {!started && (
          <button
            type="button"
            onClick={() => setStarted(true)}
            className="mt-4 rounded-md bg-action px-4 py-2.5 text-sm font-bold text-white"
          >
            Start the demo site
          </button>
        )}
      </div>

      {started && (
        <>
          <div className="mt-5 max-w-4xl overflow-hidden rounded-lg bg-surface shadow-[0_10px_30px_rgba(24,33,43,0.14)]">
            <iframe
              ref={frame}
              src={playground}
              title="Opening Hours demo site in WordPress Playground"
              width="100%"
              height={720}
              loading="eager"
              className="block w-full"
            />
          </div>
          <p className="mt-3">
            <a
              href={playground}
              target="_blank"
              rel="noopener noreferrer"
              className="text-sm font-medium underline underline-offset-4"
            >
              Open the demo site in a new tab
            </a>
          </p>
        </>
      )}

      <div className="mt-8 max-w-[72ch]">
        <a
          href={download.href}
          download
          className="inline-block rounded-md border-[1.5px] border-action px-4 py-2 text-sm font-bold text-action"
        >
          Download the plugin ({download.size})
        </a>
        <p className="mt-3 leading-relaxed text-ink/85">Upload it in Plugins, Add New Plugin, Upload Plugin.</p>
      </div>
    </section>
  );
}
