import { describe, expect, it } from "vitest";
import { checkFiles, MAX_FILES, MAX_TOTAL_BYTES } from "@/features/invoices/files";

function file(name: string, bytes = 1, type = "application/pdf"): File {
  return new File([new Uint8Array(bytes)], name, { type });
}

describe("checkFiles", () => {
  it("needs at least one file", () => {
    expect(checkFiles([])).toEqual({ ok: false, message: "Choose at least one PDF." });
  });

  it("takes up to 10 files", () => {
    const eleven = Array.from({ length: MAX_FILES + 1 }, (_, i) => file(`invoice-${i}.pdf`));
    expect(checkFiles(eleven)).toEqual({ ok: false, message: "Choose up to 10 files at a time. You chose 11." });
  });

  it("refuses a file that isn't a PDF, by name", () => {
    expect(checkFiles([file("a.pdf"), file("notes.txt", 1, "text/plain")])).toEqual({
      ok: false,
      message: "“notes.txt” isn't a PDF. Choose PDF files only.",
    });
  });

  it("takes a .pdf name or a PDF type", () => {
    expect(checkFiles([file("SCAN.PDF", 1, ""), file("statement", 1, "application/pdf")])).toEqual({ ok: true });
  });

  it("refuses more than 4 MB in total, saying how much was chosen", () => {
    expect(checkFiles([file("a.pdf", 2_726_297), file("b.pdf", 2_726_298)])).toEqual({
      ok: false,
      message: "These files come to 5.2 MB. The limit is 4 MB in total.",
    });
  });

  it("never says the files come to 4.0 MB when they are over the limit", () => {
    expect(checkFiles([file("a.pdf", MAX_TOTAL_BYTES + 1)])).toEqual({
      ok: false,
      message: "These files come to 4.1 MB. The limit is 4 MB in total.",
    });
  });

  it("takes 10 PDFs that come to exactly 4 MB", () => {
    const sizes = [...Array<number>(9).fill(419_430), 419_434];
    const ten = sizes.map((size, i) => file(`invoice-${i}.pdf`, size));
    expect(ten.reduce((sum, f) => sum + f.size, 0)).toBe(MAX_TOTAL_BYTES);
    expect(checkFiles(ten)).toEqual({ ok: true });
  });
});
