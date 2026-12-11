import { ImageResponse } from "next/og";

export const alt = "Sabeeh Wasim, full stack web developer";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** The preview card shown when the site link is shared (Upwork, chat apps, social sites). */
export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "72px 80px",
          background: "#DCE3EA",
          color: "#18212B",
        }}
      >
        <div style={{ display: "flex", fontSize: 34, fontWeight: 700 }}>Sabeeh Wasim</div>
        <div style={{ display: "flex", fontSize: 68, fontWeight: 700, lineHeight: 1.1, maxWidth: 980 }}>
          I build web apps, dashboards and automation tools for small businesses.
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 16, fontSize: 28, color: "#4E5A68" }}>
          <div style={{ display: "flex", width: 40, height: 8, background: "#2346D6" }} />
          Full stack web developer
        </div>
      </div>
    ),
    size,
  );
}
