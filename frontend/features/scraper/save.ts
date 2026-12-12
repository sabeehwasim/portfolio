/** Saves a file the page already holds under its own name: the browser's usual download, nothing fetched again. */
export function saveFile(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.hidden = true;
  document.body.append(link);
  link.click();
  link.remove();
  // Some browsers read the file after click() returns, so the URL is let go of a minute later.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
