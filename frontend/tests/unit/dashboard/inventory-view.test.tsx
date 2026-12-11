import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { FeedbackProvider } from "@/features/dashboard/components/Feedback";
import { InventoryView } from "@/features/dashboard/components/InventoryView";
import { type InventoryParams, parseInventoryParams } from "@/features/dashboard/params";
import type { InventoryRow } from "@/features/dashboard/queries/inventory";

const ROWS: InventoryRow[] = [
  {
    id: 15,
    sku: "PEN-GEL-BLACK",
    name: "Gel Pen 0.5",
    variant: "Black",
    category: "Pens",
    colour: "#23262B",
    priceCents: 450,
    stock: 0,
    reorderPoint: 10,
    daysOfCover: 0,
    state: "out",
  },
  {
    id: 7,
    sku: "NBK-DOT-A5-BLACK",
    name: "Dot Grid Notebook A5",
    variant: "Black",
    category: "Notebooks",
    colour: "#24272C",
    priceCents: 1800,
    stock: 6,
    reorderPoint: 8,
    daysOfCover: 2.4,
    state: "low",
  },
  {
    id: 3,
    sku: "PLN-WALL-KRAFT",
    name: "Monthly Wall Planner",
    variant: "Kraft",
    category: "Planners",
    colour: "#C49A6C",
    priceCents: 1600,
    stock: 30,
    reorderPoint: 5,
    daysOfCover: null,
    state: "ok",
  },
];
const CATEGORIES = ["Notebooks", "Pens", "Planners"];

function show(params: InventoryParams, rows: InventoryRow[]) {
  render(
    <FeedbackProvider>
      <InventoryView params={params} list={{ rows, categories: CATEGORIES }} />
    </FeedbackProvider>,
  );
}

describe("the inventory page", () => {
  it("lists each product with its SKU, price, stock, reorder point, days left and state", () => {
    show(parseInventoryParams({}), ROWS);

    expect(screen.getByRole("heading", { level: 1, name: "Inventory" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: "3 products" })).toBeInTheDocument();
    expect(screen.getAllByTestId("stock-state").map((cell) => cell.textContent)).toEqual(["Out of stock", "Low", "OK"]);
    expect(screen.getByText("PEN-GEL-BLACK")).toBeInTheDocument();
    expect(screen.getByText("$4.50")).toBeInTheDocument();
    expect(screen.getByText("about 2 days")).toBeInTheDocument();
    expect(screen.getByText("No sales in 14 days")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Edit stock for Gel Pen 0.5, Black" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Edit reorder point for Monthly Wall Planner, Kraft" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Restock Dot Grid Notebook A5, Black" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Export CSV" })).toHaveAttribute(
      "href",
      "/dashboard/demo/inventory/export.csv",
    );
    expect(screen.queryByRole("link", { name: "Clear filters" })).not.toBeInTheDocument();
  });

  it("shows the filters it was given and exports them", () => {
    show(parseInventoryParams({ q: "black", category: "Pens", low: "1", sort: "name" }), ROWS.slice(0, 1));

    expect(screen.getByRole("heading", { level: 2, name: "1 product matches" })).toBeInTheDocument();
    expect(screen.getByRole("searchbox", { name: "Search products" })).toHaveValue("black");
    expect(screen.getByRole("combobox", { name: "Category" })).toHaveValue("Pens");
    expect(screen.getByRole("checkbox", { name: "Running low only" })).toBeChecked();
    expect(screen.getByRole("combobox", { name: "Sort" })).toHaveValue("name");
    expect(screen.getByRole("link", { name: "Export CSV" })).toHaveAttribute(
      "href",
      "/dashboard/demo/inventory/export.csv?q=black&category=Pens&low=1&sort=name",
    );
    expect(screen.getByRole("link", { name: "Clear filters" })).toHaveAttribute("href", "/dashboard/demo/inventory?sort=name");
  });

  it("keeps a category it doesn't know in the menu, and says when nothing matches", () => {
    show(parseInventoryParams({ category: "Stickers" }), []);

    expect(screen.getByRole("combobox", { name: "Category" })).toHaveValue("Stickers");
    expect(screen.getByRole("heading", { level: 2, name: "0 products match" })).toBeInTheDocument();
    expect(screen.getByText("No products match these filters.")).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    for (const link of screen.getAllByRole("link", { name: "Clear filters" })) {
      expect(link).toHaveAttribute("href", "/dashboard/demo/inventory");
    }
  });
});
