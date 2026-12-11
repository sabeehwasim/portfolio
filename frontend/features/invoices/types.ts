/** What the converter service answers (backend/app/invoices/router.py). Amounts and quantities are decimal strings. */

export type InvoiceStatus = "read" | "check" | "partly_read" | "not_read";

export type InvoiceLine = {
  number: number;
  date: string | null;
  itemCode: string | null;
  description: string;
  quantity: string | null;
  unit: string | null;
  unitPrice: string | null;
  amount: string;
};

export type InvoiceResult = {
  file: string;
  status: InvoiceStatus;
  supplier: string | null;
  number: string | null;
  invoiceDate: string | null;
  dueDate: string | null;
  currency: string | null;
  subtotal: string | null;
  tax: string | null;
  fees: string | null;
  total: string | null;
  lines: InvoiceLine[];
  notes: string[];
};

export type ConvertSummary = { read: number; check: number; partlyRead: number; notRead: number };

export type ConvertResponse = {
  invoices: InvoiceResult[];
  summary: ConvertSummary;
  excel: { filename: string; base64: string };
};
