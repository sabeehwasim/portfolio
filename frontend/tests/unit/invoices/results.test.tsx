import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Results } from "@/features/invoices/components/Results";
import { invoice, line } from "./fixtures";

const FOUR = [
  invoice(),
  invoice({ file: "hp.pdf", status: "check", notes: ["Lines, tax and fees come to $292.99; the invoice says $302.99."] }),
  invoice({
    file: "my-invoice.pdf",
    status: "partly_read",
    supplier: null,
    number: "4471",
    total: "90.00",
    currency: "GBP",
    lines: [],
    notes: ["Read the invoice number and total. Couldn't find the date. Reading the lines needs rules for this supplier's layout."],
  }),
  invoice({
    file: "scan.pdf",
    status: "not_read",
    supplier: null,
    number: null,
    invoiceDate: null,
    total: null,
    currency: null,
    lines: [],
    notes: ["This PDF is a scanned image with no text. Reading scans needs OCR, which this demo doesn't do."],
  }),
];

function table() {
  return within(screen.getByRole("table", { name: "Invoices" }));
}

describe("Results", () => {
  it("names each status in words, beside its icon", () => {
    render(<Results invoices={FOUR} />);
    for (const word of ["Read", "Check", "Partly read", "Not read"]) {
      expect(table().getByText(word)).toBeInTheDocument();
    }
    const cards = within(screen.getByRole("list", { name: "Invoices" }));
    expect(cards.getAllByRole("listitem")).toHaveLength(4);
    expect(cards.getByText("Partly read")).toBeInTheDocument();
  });

  it("shows the file name where no supplier was read, and a dash for what's missing", () => {
    render(<Results invoices={FOUR} />);
    const row = table().getByText("my-invoice.pdf").closest("tr");
    expect(row).toHaveTextContent("4471");
    expect(row).toHaveTextContent("£90.00");
    expect(table().getByText("scan.pdf").closest("tr")).toHaveTextContent("—");
  });

  it("opens a row's lines and notes, and says so", async () => {
    const user = userEvent.setup();
    render(<Results invoices={FOUR} />);
    const toggle = table().getByRole("button", { name: "Show lines for hp.pdf" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    await user.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(toggle).toHaveAccessibleName("Hide lines for hp.pdf");
    const lines = within(table().getByRole("table", { name: "Lines of hp.pdf" }));
    expect(lines.getAllByRole("columnheader").map((cell) => cell.textContent)).toEqual([
      "Line",
      "Item code",
      "Description",
      "Quantity",
      "Unit price",
      "Amount",
    ]);
    expect(lines.getByRole("row", { name: /Kraft mailer/ })).toHaveTextContent("$0.38");
    expect(table().getByText("Lines, tax and fees come to $292.99; the invoice says $302.99.")).toBeInTheDocument();
    await user.click(toggle);
    expect(table().queryByRole("table", { name: "Lines of hp.pdf" })).toBeNull();
  });

  it("offers the notes alone when no lines were read", async () => {
    const user = userEvent.setup();
    render(<Results invoices={FOUR} />);
    await user.click(table().getByRole("button", { name: "Show notes for scan.pdf" }));
    expect(table().getByText(/scanned image with no text/)).toBeInTheDocument();
  });

  it("shows two identical notes on one invoice, with no duplicate-key warning", async () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    const user = userEvent.setup();
    const note = "The date “03/04/2026” could also be 3 April 2026; it was read month first.";
    render(<Results invoices={[invoice({ file: "twice.pdf", status: "check", lines: [], notes: [note, note] })]} />);
    await user.click(table().getByRole("button", { name: "Show notes for twice.pdf" }));
    expect(table().getAllByText(note)).toHaveLength(2);
    expect(errors.mock.calls.flat().join(" ")).not.toMatch(/same key/);
    errors.mockRestore();
  });

  it("gives freight lines a Date column and their weight with its unit", async () => {
    const freight = invoice({
      file: "hp-88207.pdf",
      supplier: "Harbor & Pine Freight",
      lines: [
        line({
          date: "2026-11-02",
          itemCode: "PU-1102-A",
          description: "Brooklyn, NY to Maspeth, NY",
          quantity: "6",
          unit: "kg",
          unitPrice: null,
          amount: "19.10",
        }),
      ],
    });
    const user = userEvent.setup();
    render(<Results invoices={[freight]} />);
    await user.click(table().getByRole("button", { name: "Show lines for hp-88207.pdf" }));
    const lines = within(table().getByRole("table", { name: "Lines of hp-88207.pdf" }));
    expect(lines.getAllByRole("columnheader").map((cell) => cell.textContent)).toEqual([
      "Line",
      "Date",
      "Item code",
      "Description",
      "Quantity",
      "Amount",
    ]);
    expect(lines.getByText("6 kg")).toBeInTheDocument();
    expect(lines.getByText("2 Nov 2026")).toBeInTheDocument();
  });
});
