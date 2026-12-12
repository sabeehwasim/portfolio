import { ImageResponse } from "next/og";
import { readCapture, ShareCard } from "@/components/project/ShareCard";

export const alt = "Orders & inventory dashboard, a demo project by Sabeeh Wasim";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

// The Today capture from `npm run capture:dashboard`, read once at build time.
const today = await readCapture("/media/dashboard/today.png");

/**
 * The preview card shown when the dashboard's page is shared. The window shows the capture's top-left corner, where
 * the day's numbers are: from (40, 96), 760px of it across. The summary breaks after "sales,", rather than leave
 * "stock." on a line of its own.
 */
export default function OpengraphImage() {
  return new ImageResponse(
    <ShareCard
      title="Orders & inventory dashboard"
      summary={["One screen for sales,", "orders and stock."]}
      window={{
        image: today,
        path: "/dashboard",
        crop: { x: 40, y: 96, width: 760 },
        size: { width: 640, height: 400 },
        at: { left: 604, top: 112 },
      }}
    />,
    size,
  );
}
