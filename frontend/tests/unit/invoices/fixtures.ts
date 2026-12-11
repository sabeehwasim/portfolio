import type { ConvertResponse, InvoiceLine, InvoiceResult } from "@/features/invoices/types";

export function line(overrides: Partial<InvoiceLine> = {}): InvoiceLine {
  return {
    number: 1,
    date: null,
    itemCode: "MLR-1014",
    description: "Kraft mailer, 10 x 14 in",
    quantity: "500",
    unit: null,
    unitPrice: "0.38",
    amount: "190.00",
    ...overrides,
  };
}

export function invoice(overrides: Partial<InvoiceResult> = {}): InvoiceResult {
  return {
    file: "northbeam-nb-24117.pdf",
    status: "read",
    supplier: "Northbeam Packaging Co.",
    number: "NB-24117",
    invoiceDate: "2026-12-01",
    dueDate: "2026-12-31",
    currency: "USD",
    subtotal: "739.00",
    tax: "48.96",
    fees: "35.00",
    total: "822.96",
    lines: [line()],
    notes: [],
    ...overrides,
  };
}

/** Six invoices as the samples come back: five read, one to check. */
export const SAMPLES_RESPONSE: ConvertResponse = {
  invoices: [
    invoice(),
    invoice({ file: "northbeam-nb-24168.pdf", number: "NB-24168" }),
    invoice({ file: "harbor-pine-hp-88207.pdf", supplier: "Harbor & Pine Freight", number: "HP-88207" }),
    invoice({
      file: "harbor-pine-hp-88241.pdf",
      status: "check",
      supplier: "Harbor & Pine Freight",
      number: "HP-88241",
      notes: ["Lines, tax and fees come to $292.99; the invoice says $302.99."],
    }),
    invoice({ file: "vogel-re-2026-0412.pdf", supplier: "Papeterie Vogel GmbH", number: "RE-2026-0412", currency: "EUR" }),
    invoice({ file: "vogel-re-2026-0437.pdf", supplier: "Papeterie Vogel GmbH", number: "RE-2026-0437", currency: "EUR" }),
  ],
  summary: { read: 5, check: 1, partlyRead: 0, notRead: 0 },
  excel: { filename: "dotwell-invoices-2026-12-12.xlsx", base64: "UEsDBA==" },
};
