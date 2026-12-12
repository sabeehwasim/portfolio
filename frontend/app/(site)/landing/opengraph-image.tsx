import { ImageResponse } from "next/og";
import { readCapture, ShareCard } from "@/components/project/ShareCard";

export const alt = "Landing page, a demo project by Sabeeh Wasim";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

// The hero capture from `npm run capture:landing`, read once at build time.
const hero = await readCapture("/media/landing/hero.png");

/**
 * The preview card shown when the launch page's overview is shared. The window shows the hero's forecast panel at
 * full size, from the peak notice down to the feeding ratios: from (668, 132), 540px of the capture across.
 */
export default function OpengraphImage() {
  return new ImageResponse(
    <ShareCard
      title="Landing page"
      summary={["A launch page with a live forecast", "and a waitlist form."]}
      window={{
        image: hero,
        path: "/landing",
        crop: { x: 668, y: 132, width: 540 },
        size: { width: 540, height: 438 },
        at: { left: 620, top: 80 },
      }}
    />,
    size,
  );
}
