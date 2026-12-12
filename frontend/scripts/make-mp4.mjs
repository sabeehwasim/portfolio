// An MP4 copy of a demo video, for Safari before iOS 17.4, which can't play WebM. Run it after a capture:
//   npm run make-mp4 -- public/media/<project>/demo.webm
// Windows' own transcoder (make-mp4.ps1) writes H.264 with no sound, and faststart.mjs then moves the file's index
// to the front, so playback starts before the whole file has arrived. Windows only: nothing else to install.
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { faststart } from "./faststart.mjs";

const input = process.argv[2];
if (!input?.endsWith(".webm")) {
  console.error("Usage: npm run make-mp4 -- <video.webm>");
  process.exit(1);
}
if (process.platform !== "win32") {
  console.error("make-mp4 uses Windows' own transcoder, so it runs on Windows only.");
  process.exit(1);
}

const source = path.resolve(input);
const target = source.replace(/\.webm$/, ".mp4");
const transcoder = fileURLToPath(new URL("./make-mp4.ps1", import.meta.url));
const run = spawnSync(
  "powershell.exe",
  ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", transcoder, "-In", source, "-OutDir", path.dirname(target), "-OutName", path.basename(target)],
  { stdio: "inherit" },
);
if (run.status !== 0) process.exit(run.status ?? 1);
writeFileSync(target, faststart(readFileSync(target)));
console.log(`Wrote ${path.relative(process.cwd(), target)}`);
