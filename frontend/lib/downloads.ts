import { statSync } from "node:fs";
import { join } from "node:path";

/**
 * A download's size for its link, such as "53 KB": the file at `href` under `public/`, in kilobytes rounded up.
 * Read when the page is prerendered, so it always matches the file the build serves.
 */
export function downloadSize(href: string): string {
  const bytes = statSync(join(process.cwd(), "public", href)).size;
  return `${Math.max(1, Math.ceil(bytes / 1024))} KB`;
}
