const XLSX_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

/** The workbook's bytes from the service's base64. */
export function workbookBlob(base64: string): Blob {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type: XLSX_TYPE });
}

/** Downloads the workbook under its own name. It is built in the browser, so nothing is fetched again. */
export function saveWorkbook(excel: { filename: string; base64: string }): void {
  const url = URL.createObjectURL(workbookBlob(excel.base64));
  const link = document.createElement("a");
  link.href = url;
  link.download = excel.filename;
  link.hidden = true;
  document.body.append(link);
  link.click();
  link.remove();
  // Some browsers read the file after click() returns, so the URL is let go of a minute later.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
