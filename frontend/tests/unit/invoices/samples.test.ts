import { describe, expect, it, vi } from "vitest";
import { ConvertError } from "@/features/invoices/api";
import { SAMPLES_FAILED } from "@/features/invoices/copy";
import { loadSamples, SAMPLE_INVOICES, SAMPLES_PATH } from "@/features/invoices/samples";

describe("the sample invoices", () => {
  it("are the six PDFs in the site's downloads, in order", () => {
    expect(SAMPLES_PATH).toBe("/downloads/invoices");
    expect(SAMPLE_INVOICES).toEqual([
      { file: "northbeam-nb-24117.pdf", supplier: "Northbeam Packaging Co.", number: "NB-24117" },
      { file: "northbeam-nb-24168.pdf", supplier: "Northbeam Packaging Co.", number: "NB-24168" },
      { file: "harbor-pine-hp-88207.pdf", supplier: "Harbor & Pine Freight", number: "HP-88207" },
      { file: "harbor-pine-hp-88241.pdf", supplier: "Harbor & Pine Freight", number: "HP-88241" },
      { file: "vogel-re-2026-0412.pdf", supplier: "Papeterie Vogel GmbH", number: "RE-2026-0412" },
      { file: "vogel-re-2026-0437.pdf", supplier: "Papeterie Vogel GmbH", number: "RE-2026-0437" },
    ]);
  });

  it("load as PDF files with their own names", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () => new Response(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d])));
    const files = await loadSamples(fetchImpl);
    expect(fetchImpl.mock.calls.map(([url]) => url)).toEqual(
      SAMPLE_INVOICES.map((sample) => `/downloads/invoices/${sample.file}`),
    );
    expect(files.map((f) => [f.name, f.type, f.size])).toEqual(
      SAMPLE_INVOICES.map((sample) => [sample.file, "application/pdf", 5]),
    );
  });

  it.each([
    ["a missing file", async () => new Response("Not found", { status: 404 })],
    ["a failed request", async () => Promise.reject(new TypeError("Failed to fetch"))],
  ])("%s means the samples didn't load", async (_, respond) => {
    const error = await loadSamples(vi.fn<typeof fetch>(respond)).catch((reason: unknown) => reason);
    expect(error).toBeInstanceOf(ConvertError);
    expect([(error as ConvertError).kind, (error as ConvertError).message]).toEqual(["busy", SAMPLES_FAILED]);
  });
});
