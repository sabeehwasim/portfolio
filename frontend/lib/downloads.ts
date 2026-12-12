import SIZES from "./download-sizes.json";

/**
 * A download's size for its link, such as "53 KB", in kilobytes rounded up. The sizes come from
 * lib/download-sizes.json, which `npm run downloads` writes beside the zips, so a page has them however it's rendered.
 */
export function downloadSize(href: string): string {
  const bytes = (SIZES as Record<string, number>)[href];
  if (bytes === undefined) throw new Error(`No size for ${href}: is it in scripts/build-downloads.mjs?`);
  return `${Math.max(1, Math.ceil(bytes / 1024))} KB`;
}
