import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { FeedbackProvider } from "@/features/dashboard/components/Feedback";
import { OrdersView } from "@/features/dashboard/components/OrdersView";
import { type OrderParams, parseOrderParams } from "@/features/dashboard/params";
import type { OrderList, OrderRow } from "@/features/dashboard/queries/orders";

/** Friday noon in New York. */
const NOW = new Date("2026-12-11T17:00:00Z");
const TODAY = "2026-12-11";

const planner = { productId: 1, name: "2027 Weekly Planner", variant: "Sage", colour: "#8fa98a" };
const pens = { productId: 15, name: "Gel Pen 0.5", variant: "Black", colour: "#23262b" };

const ROWS: OrderRow[] = [
  {
    id: 404,
    number: 10404,
    placedAt: new Date("2026-12-09T03:10:00Z"),
    customerName: "Willa Quintero",
    items: [
      { ...planner, quantity: 2 },
      { ...pens, quantity: 3 },
    ],
    itemCount: 5,
    totalCents: 4150,
    status: "to_pack",
    shipBy: "2026-12-10",
  },
  {
    id: 380,
    number: 10380,
    placedAt: new Date("2026-12-04T15:00:00Z"),
    customerName: "Noah Kim",
    items: [{ ...pens, quantity: 1 }],
    itemCount: 1,
    totalCents: 450,
    status: "delivered",
    shipBy: "2026-12-06",
  },
];

function show(params: OrderParams, list: OrderList) {
  render(
    <FeedbackProvider>
      <OrdersView params={params} list={list} today={TODAY} now={NOW} />
    </FeedbackProvider>,
  );
}

describe("the orders page", () => {
  it("lists the page's orders with links, items, totals and a status menu", () => {
    show(parseOrderParams({}), { rows: ROWS, total: 2, page: 1, pageCount: 1 });

    expect(screen.getByRole("heading", { level: 1, name: "Orders" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "#10404" })).toHaveAttribute("href", "/dashboard/demo/orders/10404");
    expect(screen.getAllByTestId("order-customer").map((cell) => cell.textContent)).toEqual([
      "Willa Quintero",
      "Noah Kim",
    ]);
    expect(screen.getByText("5 items")).toBeInTheDocument();
    expect(screen.getByText("1 item")).toBeInTheDocument();
    expect(screen.getByText("$41.50")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "To pack, status of order #10404" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Delivered, status of order #10380" })).toBeInTheDocument();
    expect(screen.getByText("Overdue")).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "Select all orders on this page" })).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "Select order #10380" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Export CSV" })).toHaveAttribute(
      "href",
      "/dashboard/demo/orders/export.csv",
    );
    expect(screen.queryByRole("link", { name: "Clear filters" })).not.toBeInTheDocument();
    expect(screen.queryByRole("navigation", { name: "Pages" })).not.toBeInTheDocument();
  });

  it("shows the filters it was given, exports them, and pages through them", () => {
    const params = parseOrderParams({ q: "ada", status: "packed", sort: "total", page: "2" });
    show(params, { rows: ROWS, total: 27, page: 2, pageCount: 2 });

    expect(screen.getByRole("checkbox", { name: "Packed" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "To pack" })).not.toBeChecked();
    expect(screen.getByRole("combobox", { name: "Placed" })).toHaveValue("all");
    expect(screen.getByRole("combobox", { name: "Sort" })).toHaveValue("total");
    expect(screen.getByRole("link", { name: "Export CSV" })).toHaveAttribute(
      "href",
      "/dashboard/demo/orders/export.csv?q=ada&status=packed&sort=total",
    );
    expect(screen.getByRole("link", { name: "Clear filters" })).toHaveAttribute("href", "/dashboard/demo/orders?sort=total");

    const pages = screen.getByRole("navigation", { name: "Pages" });
    expect(within(pages).getByText("26–27 of 27")).toBeInTheDocument();
    expect(within(pages).getByRole("link", { name: "Previous page" })).toHaveAttribute(
      "href",
      "/dashboard/demo/orders?q=ada&status=packed&sort=total",
    );
    expect(within(pages).queryByRole("link", { name: "Next page" })).not.toBeInTheDocument();
  });

  it("says when nothing matches, with a way back to every order", () => {
    show(parseOrderParams({ status: "refunded", placed: "today" }), { rows: [], total: 0, page: 1, pageCount: 1 });

    expect(screen.getByText("No orders match these filters.")).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    for (const link of screen.getAllByRole("link", { name: "Clear filters" })) {
      expect(link).toHaveAttribute("href", "/dashboard/demo/orders");
    }
  });
});
