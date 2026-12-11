import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { ImportState } from "@/features/dashboard/actions";
import { FeedbackProvider, FeedbackRegion } from "@/features/dashboard/components/Feedback";
import { ImportForm } from "@/features/dashboard/components/ImportForm";
import { BUSY_MESSAGE, EXPIRED_TITLE } from "@/features/dashboard/copy";
import type { ImportPreview } from "@/features/dashboard/csv/import";

const PREVIEW: ImportPreview = {
  changes: [
    {
      productId: 7,
      sku: "NBK-DOT-A5-BLACK",
      name: "Dot Grid Notebook A5",
      variant: "Black",
      fields: [
        { field: "stock", before: 9, after: 240 },
        { field: "priceCents", before: 1800, after: 1950 },
      ],
    },
  ],
  newProducts: [
    {
      sku: "STK-ROUND-SAGE",
      name: "Round Stickers",
      variant: "Sage",
      category: "Stickers",
      colour: "#9DB59A",
      priceCents: 450,
      stock: 60,
      reorderPoint: 12,
    },
    {
      sku: "NBK-DOT-A5-OLIVE",
      name: "Dot Grid Notebook A5",
      variant: "Olive",
      category: "Notebooks",
      colour: "#6B7A3C",
      priceCents: 1800,
      stock: 40,
      reorderPoint: 10,
    },
  ],
  unchanged: 1,
  errors: [{ row: 9, reason: "Stock must be a whole number from 0 to 100,000." }],
};

type Action = (previous: ImportState, form: FormData) => Promise<ImportState>;

function showForm(
  previewResult: ImportState = { status: "preview", csv: "sku\n", fileName: "dotwell-stock-update.csv", preview: PREVIEW },
  applyResult: ImportState = { status: "applied", message: "Applied 3 changes" },
) {
  const previewAction = vi.fn<Action>(async () => previewResult);
  const applyAction = vi.fn<Action>(async () => applyResult);
  render(
    <FeedbackProvider>
      <ImportForm previewAction={previewAction} applyAction={applyAction} />
      <FeedbackRegion />
    </FeedbackProvider>,
  );
  return { previewAction, applyAction };
}

describe("the import form", () => {
  it("offers a file to choose, a sample to try and the sample to download", () => {
    showForm();
    expect(screen.getByLabelText("Choose a CSV file")).toHaveAttribute("type", "file");
    expect(screen.getByRole("button", { name: "Preview" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Try a sample file" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Download the sample file" })).toHaveAttribute(
      "href",
      "/dashboard/demo/inventory/import/sample.csv",
    );
  });

  it("previews the sample with every change, then applies it", async () => {
    const user = userEvent.setup();
    const { previewAction, applyAction } = showForm();

    await user.click(screen.getByRole("button", { name: "Try a sample file" }));
    const heading = await screen.findByRole("heading", { name: "Preview of dotwell-stock-update.csv" });
    expect(heading).toHaveFocus();
    expect(previewAction.mock.calls[0][1].get("sample")).toBe("1");

    const changes = screen.getByRole("table", { name: "Changes" });
    expect(within(changes).getAllByRole("row")).toHaveLength(2);
    expect(within(changes).getByRole("cell", { name: "9 to 240" })).toBeInTheDocument();
    expect(within(changes).getByRole("cell", { name: "$18.00 to $19.50" })).toBeInTheDocument();
    const added = screen.getByRole("table", { name: "New products" });
    expect(within(added).getAllByRole("row")).toHaveLength(3);
    expect(within(added).getByText("STK-ROUND-SAGE")).toBeInTheDocument();
    expect(screen.getByText("1 row unchanged")).toBeInTheDocument();
    const errors = screen.getByRole("table", { name: "Errors" });
    expect(within(errors).getByRole("cell", { name: "9" })).toBeInTheDocument();
    expect(within(errors).getByRole("cell", { name: "Stock must be a whole number from 0 to 100,000." })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Apply 3 changes" }));
    expect(await within(screen.getByRole("status")).findByText("Applied 3 changes")).toBeInTheDocument();
    expect(applyAction.mock.calls[0][1].get("csv")).toBe("sku\n");
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open inventory" })).toHaveAttribute("href", "/dashboard/demo/inventory");
  });

  it("goes back to choosing a file on Cancel, without sending anything", async () => {
    const user = userEvent.setup();
    const { applyAction } = showForm();

    await user.click(screen.getByRole("button", { name: "Try a sample file" }));
    await user.click(await screen.findByRole("button", { name: "Cancel" }));

    expect(await screen.findByLabelText("Choose a CSV file")).toHaveFocus();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    expect(applyAction).not.toHaveBeenCalled();
  });

  it("sends a chosen file, and refuses a missing file or one over 200 KB before sending anything", async () => {
    const user = userEvent.setup();
    const { previewAction } = showForm({ status: "error", message: "The file needs a sku column." });

    await user.click(screen.getByRole("button", { name: "Preview" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Choose a CSV file first.");

    await user.upload(screen.getByLabelText("Choose a CSV file"), new File(["x".repeat(200 * 1024 + 1)], "big.csv"));
    await user.click(screen.getByRole("button", { name: "Preview" }));
    // The earlier alert stays until the new state lands, so wait for its new text.
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("The file is larger than 200 KB."));
    expect(previewAction).not.toHaveBeenCalled();

    await user.upload(screen.getByLabelText("Choose a CSV file"), new File(["name\nGel Pen\n"], "stock.csv"));
    await user.click(screen.getByRole("button", { name: "Preview" }));
    expect(await screen.findByText("The file needs a sku column.")).toBeInTheDocument();
    expect((previewAction.mock.calls[0][1].get("file") as File).name).toBe("stock.csv");
  });

  it("keeps the preview and says why when the demo is busy or the copy has gone", async () => {
    const user = userEvent.setup();
    const { applyAction } = showForm(undefined, { status: "busy" });
    await user.click(screen.getByRole("button", { name: "Try a sample file" }));

    await user.click(await screen.findByRole("button", { name: "Apply 3 changes" }));
    expect(await within(screen.getByRole("status")).findByText(BUSY_MESSAGE)).toBeInTheDocument();
    expect(await screen.findByRole("button", { name: "Apply 3 changes" })).toBeEnabled();
    expect(screen.getByRole("table", { name: "Changes" })).toBeInTheDocument();

    applyAction.mockResolvedValueOnce({ status: "expired" });
    await user.click(screen.getByRole("button", { name: "Apply 3 changes" }));
    expect(await screen.findByRole("heading", { name: EXPIRED_TITLE })).toBeInTheDocument();
    expect(await screen.findByRole("button", { name: "Apply 3 changes" })).toBeEnabled();
    expect(screen.getByRole("table", { name: "Changes" })).toBeInTheDocument();
  });

  it("has nothing to apply when the file changes nothing", async () => {
    const user = userEvent.setup();
    showForm({
      status: "preview",
      csv: "sku\n",
      fileName: "same.csv",
      preview: { changes: [], newProducts: [], unchanged: 4, errors: [] },
    });

    await user.click(screen.getByRole("button", { name: "Try a sample file" }));
    expect(await screen.findByText("Nothing to apply.")).toBeInTheDocument();
    expect(screen.getByText("4 rows unchanged")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Apply/ })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeInTheDocument();
  });
});
