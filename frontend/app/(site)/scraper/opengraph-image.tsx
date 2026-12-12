import { ImageResponse } from "next/og";
import { readCapture, ShareCard } from "@/components/project/ShareCard";

export const alt = "Web scraper, a demo project by Sabeeh Wasim";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

// The finished run's capture from `npm run capture:scraper`, read once at build time.
const done = await readCapture("/media/scraper/done.png");

/**
 * The preview card shown when the web scraper's overview is shared. The window shows the run's summary line and the
 * table's first rows, from the titles across to the ratings: from (84, 8), 800px of the capture across.
 */
export default function OpengraphImage() {
  return new ImageResponse(
    <ShareCard
      title="Web scraper"
      summary={["Collects a practice bookshop's", "prices and stock into Excel."]}
      window={{
        image: done,
        path: "/scraper",
        crop: { x: 84, y: 8, width: 800 },
        size: { width: 600, height: 335 },
        at: { left: 596, top: 131 },
      }}
    />,
    size,
  );
}
