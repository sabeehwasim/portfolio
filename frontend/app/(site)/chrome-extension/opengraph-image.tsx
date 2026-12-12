import { ImageResponse } from "next/og";
import { readCapture, ShareCard } from "@/components/project/ShareCard";

export const alt = "Chrome extension, a demo project by Sabeeh Wasim";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

// The cover from `npm run capture:chrome-extension`, read once at build time.
const panel = await readCapture("/media/chrome-extension/panel.png");

/**
 * The preview card shown when the Chrome extension's overview is shared. The window shows the whole panel with the
 * price table chosen, and the table's prices on the page beside it: from (540, 2), just past the page's heading, to
 * the capture's right edge.
 */
export default function OpengraphImage() {
  return new ImageResponse(
    <ShareCard
      title="Chrome extension"
      summary={["Copies any table on a web page", "into Excel or Google Sheets."]}
      window={{
        image: panel,
        path: "/chrome-extension",
        crop: { x: 540, y: 2, width: 740 },
        size: { width: 580, height: 410 },
        at: { left: 604, top: 94 },
      }}
    />,
    size,
  );
}
