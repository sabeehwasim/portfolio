import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ConvertError, convertInvoices } from "@/features/invoices/api";
import { Converter } from "@/features/invoices/components/Converter";
import { STARTING_UP } from "@/features/invoices/copy";
import { saveWorkbook } from "@/features/invoices/download";
import { loadSamples } from "@/features/invoices/samples";
import type { ConvertResponse } from "@/features/invoices/types";
import { SAMPLES_RESPONSE } from "./fixtures";

vi.mock("@/features/invoices/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/features/invoices/api")>()),
  convertInvoices: vi.fn(),
}));
vi.mock("@/features/invoices/samples", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/features/invoices/samples")>()),
  loadSamples: vi.fn(),
}));
vi.mock("@/features/invoices/download", () => ({ saveWorkbook: vi.fn(), workbookBlob: vi.fn() }));

const pdf = (name: string) => new File(["%PDF-"], name, { type: "application/pdf" });
const SAMPLE_FILES = ["a.pdf", "b.pdf", "c.pdf", "d.pdf", "e.pdf", "f.pdf"].map(pdf);
const SAMPLES_BUTTON = { name: "Use the 6 sample invoices" };
const SUMMARY = { name: "6 invoices: 5 read, 1 to check" };

beforeEach(() => {
  vi.mocked(loadSamples).mockResolvedValue(SAMPLE_FILES);
  vi.mocked(convertInvoices).mockResolvedValue(SAMPLES_RESPONSE);
});

afterEach(() => {
  vi.clearAllMocks();
  vi.useRealTimers();
});

describe("Converter", () => {
  it("pressing the samples button twice sends one request", async () => {
    let finish!: (response: ConvertResponse) => void;
    vi.mocked(convertInvoices).mockReturnValue(new Promise((resolve) => (finish = resolve)));
    render(<Converter />);
    const button = screen.getByRole("button", SAMPLES_BUTTON);
    fireEvent.click(button);
    fireEvent.click(button);
    expect(await screen.findByRole("button", { name: "Reading 6 invoices…" })).toBeDisabled();
    expect(screen.getByLabelText("Choose PDF files")).toBeDisabled();
    await act(async () => finish(SAMPLES_RESPONSE));
    expect(loadSamples).toHaveBeenCalledTimes(1);
    expect(convertInvoices).toHaveBeenCalledTimes(1);
  });

  it("shows the starting-up note after 3 seconds", async () => {
    vi.useFakeTimers();
    vi.mocked(convertInvoices).mockReturnValue(new Promise(() => {}));
    render(<Converter />);
    fireEvent.click(screen.getByRole("button", SAMPLES_BUTTON));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2_999);
    });
    expect(screen.queryByText(STARTING_UP)).toBeNull();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });
    expect(screen.getByText(STARTING_UP)).toBeInTheDocument();
  });

  it("shows results, focuses the summary, and downloads the workbook", async () => {
    const user = userEvent.setup();
    render(<Converter />);
    await user.click(screen.getByRole("button", SAMPLES_BUTTON));
    const summary = await screen.findByRole("heading", SUMMARY);
    expect(summary).toHaveFocus();
    // Focus announces it; a live region around it as well would have some screen readers read it twice.
    expect(summary.closest("[aria-live]")).toBeNull();
    expect(convertInvoices).toHaveBeenCalledWith(SAMPLE_FILES);
    expect(screen.queryByText(STARTING_UP)).toBeNull();
    await user.click(screen.getByRole("button", { name: "Download Excel" }));
    expect(saveWorkbook).toHaveBeenCalledWith(SAMPLES_RESPONSE.excel);
  });

  it("converts the visitor's own PDFs, naming how many it is reading", async () => {
    let finish!: (response: ConvertResponse) => void;
    vi.mocked(convertInvoices).mockReturnValue(new Promise((resolve) => (finish = resolve)));
    const user = userEvent.setup();
    render(<Converter />);
    await user.upload(screen.getByLabelText("Choose PDF files"), [pdf("mine.pdf")]);
    expect(screen.getByLabelText("Reading 1 invoice…")).toBeDisabled();
    expect(convertInvoices).toHaveBeenCalledWith([expect.objectContaining({ name: "mine.pdf" })]);
    await act(async () => finish(SAMPLES_RESPONSE));
    expect(await screen.findByRole("heading", SUMMARY)).toBeInTheDocument();
  });

  it("converts PDFs dropped on the panel", async () => {
    const { container } = render(<Converter />);
    const zone = container.querySelector("[data-dropzone]");
    if (!zone) throw new Error("no drop zone");
    fireEvent.dragOver(zone, { dataTransfer: { files: [pdf("dropped.pdf")], types: ["Files"] } });
    expect(zone).toHaveAttribute("data-dragging", "true");
    fireEvent.drop(zone, { dataTransfer: { files: [pdf("dropped.pdf")], types: ["Files"] } });
    expect(await screen.findByRole("heading", SUMMARY)).toBeInTheDocument();
    expect(convertInvoices).toHaveBeenCalledWith([expect.objectContaining({ name: "dropped.pdf" })]);
  });

  it("refuses a non-PDF before sending", async () => {
    const user = userEvent.setup({ applyAccept: false });
    render(<Converter />);
    await user.upload(screen.getByLabelText("Choose PDF files"), [
      pdf("a.pdf"),
      new File(["hello"], "notes.txt", { type: "text/plain" }),
    ]);
    expect(screen.getByRole("alert")).toHaveTextContent("“notes.txt” isn't a PDF. Choose PDF files only.");
    expect(convertInvoices).not.toHaveBeenCalled();
  });

  it("shows the service's message when it refuses", async () => {
    const message = "You've converted 20 batches this hour. Try again in 12 minutes.";
    vi.mocked(convertInvoices).mockRejectedValue(new ConvertError("rate_limited", message));
    const user = userEvent.setup();
    render(<Converter />);
    await user.click(screen.getByRole("button", SAMPLES_BUTTON));
    expect(await screen.findByRole("alert")).toHaveTextContent(message);
    expect(screen.getByRole("button", SAMPLES_BUTTON)).toBeEnabled();
  });

  it("start over returns to the upload panel", async () => {
    const user = userEvent.setup();
    render(<Converter />);
    await user.click(screen.getByRole("button", SAMPLES_BUTTON));
    await screen.findByRole("heading", SUMMARY);
    expect(screen.queryByRole("button", SAMPLES_BUTTON)).toBeNull();
    await user.click(screen.getByRole("button", { name: "Start over" }));
    expect(screen.queryByRole("heading", SUMMARY)).toBeNull();
    expect(screen.getByRole("button", SAMPLES_BUTTON)).toBeEnabled();
    expect(screen.getByLabelText("Choose PDF files")).toHaveFocus();
  });

  it("links each sample PDF, opening in a new tab", () => {
    render(<Converter />);
    const link = screen.getByRole("link", { name: "Harbor & Pine Freight: HP-88241 (PDF)" });
    expect(link).toHaveAttribute("href", "/downloads/invoices/harbor-pine-hp-88241.pdf");
    expect(link).toHaveAttribute("target", "_blank");
    expect(screen.getAllByRole("link", { name: /\(PDF\)$/ })).toHaveLength(6);
  });
});
