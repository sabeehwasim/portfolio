import { ConvertError } from "./api";
import { SAMPLES_FAILED } from "./copy";

export const SAMPLES_PATH = "/downloads/invoices";

/** The six sample PDFs in public/downloads/invoices (made by e2e/samples/invoices.samples.ts). */
export const SAMPLE_INVOICES: { file: string; supplier: string; number: string }[] = [
  { file: "northbeam-nb-24117.pdf", supplier: "Northbeam Packaging Co.", number: "NB-24117" },
  { file: "northbeam-nb-24168.pdf", supplier: "Northbeam Packaging Co.", number: "NB-24168" },
  { file: "harbor-pine-hp-88207.pdf", supplier: "Harbor & Pine Freight", number: "HP-88207" },
  { file: "harbor-pine-hp-88241.pdf", supplier: "Harbor & Pine Freight", number: "HP-88241" },
  { file: "vogel-re-2026-0412.pdf", supplier: "Papeterie Vogel GmbH", number: "RE-2026-0412" },
  { file: "vogel-re-2026-0437.pdf", supplier: "Papeterie Vogel GmbH", number: "RE-2026-0437" },
];

/** The samples as files, so they go through the same upload as a visitor's own PDFs. */
export async function loadSamples(fetchImpl: typeof fetch = (input, init) => fetch(input, init)): Promise<File[]> {
  try {
    return await Promise.all(
      SAMPLE_INVOICES.map(async (sample) => {
        const response = await fetchImpl(`${SAMPLES_PATH}/${sample.file}`);
        if (!response.ok) throw new Error(`The sample answered ${response.status}`);
        return new File([await response.arrayBuffer()], sample.file, { type: "application/pdf" });
      }),
    );
  } catch {
    throw new ConvertError("busy", SAMPLES_FAILED);
  }
}
