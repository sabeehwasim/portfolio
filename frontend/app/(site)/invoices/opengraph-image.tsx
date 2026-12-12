import { ImageResponse } from "next/og";
import { readCapture, ShareCard } from "@/components/project/ShareCard";

export const alt = "Invoices to Excel, a demo project by Sabeeh Wasim";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

// The results capture from `npm run capture:invoices`, read once at build time.
const results = await readCapture("/media/invoices/results.png");

/**
 * The preview card shown when the invoice converter's page is shared. The window shows the summary line and the
 * first four invoices, the one to check among them: from (44, 290), 608px of the capture across. The card's right
 * edge cuts the window, so the status, supplier and number columns show. The summary breaks after "PDFs,", so
 * neither half of the sentence is left hanging.
 */
export default function OpengraphImage() {
  return new ImageResponse(
    <ShareCard
      title="Invoices to Excel"
      summary={["Upload the PDFs,", "download one spreadsheet."]}
      window={{
        image: results,
        path: "/invoices",
        crop: { x: 44, y: 290, width: 608 },
        size: { width: 640, height: 400 },
        at: { left: 604, top: 112 },
      }}
    />,
    size,
  );
}
