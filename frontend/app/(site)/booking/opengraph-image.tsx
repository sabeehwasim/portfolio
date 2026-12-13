import { ImageResponse } from "next/og";
import { readCapture, ShareCard } from "@/components/project/ShareCard";

export const alt = "Booking system, a demo project by Sabeeh Wasim";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

// The staff calendar from `npm run capture:booking`, read once at build time.
const calendar = await readCapture("/media/booking/calendar.png");

/**
 * The preview card shown when the booking system's page is shared. The window shows the calendar's top-left: the
 * day, the week's counts and the first stylists' appointments, from (40, 120), 790px of it across, so the Previous
 * day button isn't cut.
 */
export default function OpengraphImage() {
  return new ImageResponse(
    <ShareCard
      title="Booking system"
      summary={["Customers pick a time,", "staff see their day."]}
      window={{
        image: calendar,
        path: "/booking",
        crop: { x: 40, y: 120, width: 790 },
        size: { width: 640, height: 400 },
        at: { left: 604, top: 112 },
      }}
    />,
    size,
  );
}
