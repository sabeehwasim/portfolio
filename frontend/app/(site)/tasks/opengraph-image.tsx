import { ImageResponse } from "next/og";
import { readCapture, ShareCard } from "@/components/project/ShareCard";

export const alt = "Task board, a demo project by Sabeeh Wasim";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

// The board capture from `npm run capture:tasks`, read once at build time.
const board = await readCapture("/media/tasks/board.png");

/**
 * The preview card shown when the task board's overview is shared. The window shows three of the board's columns,
 * Ideas, To do and Doing, from their headers down: from (52, 322), 856px of the capture across.
 */
export default function OpengraphImage() {
  return new ImageResponse(
    <ShareCard
      title="Task board"
      summary={["A drag-and-drop team board", "that saves in your browser."]}
      window={{
        image: board,
        path: "/tasks",
        crop: { x: 52, y: 322, width: 856 },
        size: { width: 600, height: 335 },
        at: { left: 596, top: 131 },
      }}
    />,
    size,
  );
}
