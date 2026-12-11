import { formatSize } from "./format";

export const MAX_FILES = 10;
export const MAX_TOTAL_BYTES = 4 * 1024 * 1024;

export type FileCheck = { ok: true } | { ok: false; message: string };

/** The service's limits, checked before anything is sent, so the visitor hears about them at once. */
export function checkFiles(files: File[]): FileCheck {
  if (files.length === 0) return { ok: false, message: "Choose at least one PDF." };
  if (files.length > MAX_FILES) {
    return { ok: false, message: `Choose up to ${MAX_FILES} files at a time. You chose ${files.length}.` };
  }
  const other = files.find((file) => !isPdf(file));
  if (other) return { ok: false, message: `“${other.name}” isn't a PDF. Choose PDF files only.` };
  const total = files.reduce((sum, file) => sum + file.size, 0);
  if (total > MAX_TOTAL_BYTES) {
    return { ok: false, message: `These files come to ${formatSize(total)}. The limit is 4 MB in total.` };
  }
  return { ok: true };
}

/** By type or by name: some systems send PDFs without a type. */
function isPdf(file: File): boolean {
  return file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
}
