import { readFile } from "node:fs/promises";
import { join } from "node:path";

/** A capture in `public/` as a data URL, for a share card to draw. Read once, when the card is built. */
export async function readCapture(publicPath: string): Promise<string> {
  return `data:image/png;base64,${await readFile(join(process.cwd(), "public", publicPath), "base64")}`;
}

/** The app window on a share card, looking into a 1280×800 capture of the demo. */
export type ShareWindow = {
  /** The capture, from `readCapture`. */
  image: string;
  /** The page's address in the window's bar, such as "/invoices". */
  path: string;
  /** Where the window looks into the capture: from (x, y), `width` pixels of it across. */
  crop: { x: number; y: number; width: number };
  /** The window's picture area, under its bar. */
  size: { width: number; height: number };
  /** Where the window sits on the card. A window that runs past the card's right edge is cut there. */
  at: { left: number; top: number };
};

function Dot() {
  return <div style={{ display: "flex", width: 10, height: 10, borderRadius: 10, background: "#C3CCD6" }} />;
}

/**
 * The picture shown when a project's overview page is shared: the project's title and summary on the portfolio's
 * colours, beside the demo in a tilted app window like the home page's. `summary` is given as the lines it should
 * break into, so no line is left hanging. Drawn by `ImageResponse` at 1200×630.
 */
export function ShareCard({ title, summary, window }: { title: string; summary: string[]; window: ShareWindow }) {
  const scale = window.size.width / window.crop.width;
  return (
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
          <div style={{ display: "flex", fontSize: 60, lineHeight: 1.08, letterSpacing: -1 }}>{title}</div>
          <div style={{ display: "flex", flexDirection: "column", fontSize: 28, lineHeight: 1.3, color: "#4E5A68" }}>
            {summary.map((line) => (
              <div key={line} style={{ display: "flex" }}>
                {line}
              </div>
            ))}
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 16, fontSize: 26, color: "#4E5A68" }}>
          <div style={{ display: "flex", width: 40, height: 8, background: "#2346D6" }} />A working demo with sample data
        </div>
      </div>
      <div
        style={{
          position: "absolute",
          left: window.at.left,
          top: window.at.top,
          width: window.size.width,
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
          <div style={{ display: "flex", marginLeft: 6 }}>{window.path}</div>
        </div>
        <div
          style={{
            display: "flex",
            position: "relative",
            width: window.size.width,
            height: window.size.height,
            overflow: "hidden",
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- ImageResponse draws plain <img> elements. */}
          <img
            src={window.image}
            alt=""
            width={1280 * scale}
            height={800 * scale}
            style={{ position: "absolute", left: -window.crop.x * scale, top: -window.crop.y * scale }}
          />
        </div>
      </div>
    </div>
  );
}
