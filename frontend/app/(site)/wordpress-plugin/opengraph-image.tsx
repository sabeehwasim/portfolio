import { ImageResponse } from "next/og";
import { readCapture, ShareCard } from "@/components/project/ShareCard";

export const alt = "WordPress plugin, a demo project by Sabeeh Wasim";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

// The cover from `npm run capture:wordpress-plugin`, read once at build time.
const page = await readCapture("/media/wordpress-plugin/page.png");

/**
 * The preview card shown when the WordPress plugin's overview is shared. The window shows the bakery's page from just
 * above the open-now badge down to today's row in the week: from (300, 214), 730 pixels across, which at the window's
 * width is 516 pixels down.
 */
export default function OpengraphImage() {
  return new ImageResponse(
    <ShareCard
      title="WordPress plugin"
      summary={["Shows a shop's opening hours", "and whether it's open right now."]}
      window={{
        image: page,
        path: "/wordpress-plugin",
        crop: { x: 300, y: 214, width: 730 },
        size: { width: 580, height: 410 },
        at: { left: 604, top: 94 },
      }}
    />,
    size,
  );
}
