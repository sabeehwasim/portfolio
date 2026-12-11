import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

export const alt = "Orders & inventory dashboard, a demo project by Sabeeh Wasim";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

// The Today capture from `npm run capture:dashboard`, read once at build time.
const today = `data:image/png;base64,${await readFile(join(process.cwd(), "public/media/dashboard/today.png"), "base64")}`;

// The window shows the capture's top-left corner, where the day's numbers are: from (40, 96), 760px of it across.
const CROP = { x: 40, y: 96, width: 760 };
const WINDOW = { width: 640, height: 400 };
const SCALE = WINDOW.width / CROP.width;

function Dot() {
  return <div style={{ display: "flex", width: 10, height: 10, borderRadius: 10, background: "#C3CCD6" }} />;
}

/**
 * The preview card shown when the dashboard's page is shared: its title on the portfolio's colours, beside the
 * Today screen in a tilted app window like the home page's.
 */
export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          position: "relative",
          background: "#DCE3EA",
          color: "#18212B",
        }}
      >
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            width: 560,
            padding: "72px 0 72px 80px",
          }}
        >
          <div style={{ display: "flex", fontSize: 30 }}>Sabeeh Wasim</div>
          <div style={{ display: "flex", flexDirection: "column", gap: 22 }}>
            <div style={{ display: "flex", fontSize: 60, lineHeight: 1.08, letterSpacing: -1 }}>
              {"Orders & inventory dashboard"}
            </div>
            {/* Narrow enough to break after "sales,", rather than leave "stock." on a line of its own. */}
            <div style={{ display: "flex", maxWidth: 330, fontSize: 28, lineHeight: 1.3, color: "#4E5A68" }}>
              One screen for sales, orders and stock.
            </div>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 16, fontSize: 26, color: "#4E5A68" }}>
            <div style={{ display: "flex", width: 40, height: 8, background: "#2346D6" }} />A working demo with sample data
          </div>
        </div>
        <div
          style={{
            position: "absolute",
            left: 604,
            top: 112,
            width: WINDOW.width,
            display: "flex",
            flexDirection: "column",
            borderRadius: 14,
            overflow: "hidden",
            background: "#FFFFFF",
            boxShadow: "0 18px 40px rgba(24, 33, 43, 0.22)",
            transform: "rotate(-1.5deg)",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 7,
              height: 32,
              padding: "0 14px",
              background: "#EEF2F6",
              color: "#4E5A68",
              fontSize: 15,
            }}
          >
            <Dot />
            <Dot />
            <Dot />
            <div style={{ display: "flex", marginLeft: 6 }}>/dashboard</div>
          </div>
          <div style={{ display: "flex", position: "relative", width: WINDOW.width, height: WINDOW.height, overflow: "hidden" }}>
            {/* eslint-disable-next-line @next/next/no-img-element -- ImageResponse draws plain <img> elements. */}
            <img
              src={today}
              alt=""
              width={1280 * SCALE}
              height={800 * SCALE}
              style={{ position: "absolute", left: -CROP.x * SCALE, top: -CROP.y * SCALE }}
            />
          </div>
        </div>
      </div>
    ),
    size,
  );
}
