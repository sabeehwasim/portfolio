import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { FeedbackProvider } from "@/features/dashboard/components/Feedback";
import { OrderDetailView, OrderMissing } from "@/features/dashboard/components/OrderDetailView";
import type { OrderDetail } from "@/features/dashboard/queries/orders";

/** Friday noon in New York. */
const NOW = new Date("2026-12-11T17:00:00Z");

const ORDER: OrderDetail = {
  id: 482,
  number: 10482,
  customerName: "Maya Chen",
  shipCity: "Portland, OR",
  status: "packed",
  placedAt: new Date("2026-12-11T14:42:00Z"),
  shipBy: "2026-12-13",
  statusChangedAt: new Date("2026-12-11T16:05:00Z"),
  totalCents: 3300,
  lines: [
    {
      productId: 3,
      name: "Washi Tape",
      variant: "Mint",
      sku: "TAPE-MNT",
      colour: "#9fd8c4",
      quantity: 2,
      unitPriceCents: 450,
      lineCents: 900,
    },
    {
      productId: 7,
      name: "2027 Weekly Planner",
      variant: "Sage",
      sku: "PLN-27-SGE",
      colour: "#8fa98a",
      quantity: 1,
      unitPriceCents: 2400,
      lineCents: 2400,
    },
  ],
};

/** The value beside a label in the order's facts. */
function fact(label: string): string | null {
  return screen.getByText(label, { selector: "dt" }).nextElementSibling?.textContent ?? null;
}

describe("an order's page", () => {
  it("shows the customer, every line with its price, the total and the order's dates", () => {
    render(
      <FeedbackProvider>
        <OrderDetailView order={ORDER} today="2026-12-11" now={NOW} />
      </FeedbackProvider>,
    );

    expect(screen.getByRole("heading", { level: 1, name: "Order #10482" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to orders" })).toHaveAttribute("href", "/dashboard/demo/orders");
    expect(screen.getByText("Maya Chen")).toBeInTheDocument();
    expect(screen.getByText("Portland, OR")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Packed, status of order #10482" })).toBeInTheDocument();

    const tape = screen.getByText("Washi Tape").closest("li");
    expect(tape).not.toBeNull();
    const line = within(tape as HTMLElement);
    expect(line.getByText("Mint")).toBeInTheDocument();
    expect(line.getByText("TAPE-MNT")).toBeInTheDocument();
    expect(line.getByText("2 × $4.50")).toBeInTheDocument();
    expect(line.getByText("$9.00")).toBeInTheDocument();
    expect(screen.getByText("$33.00")).toBeInTheDocument();

    expect(fact("Placed")).toBe("Today, 9:42 AM");
    expect(fact("Ship by")).toBe("Sun, Dec 13");
    expect(fact("Last status change")).toBe("Today, 11:05 AM");
  });

  it("marks a ship-by date that has passed while the order waits to be packed", () => {
    render(
      <FeedbackProvider>
        <OrderDetailView order={{ ...ORDER, status: "to_pack", shipBy: "2026-12-10" }} today="2026-12-11" now={NOW} />
      </FeedbackProvider>,
    );
    expect(fact("Ship by")).toBe("Thu, Dec 10 Overdue");
  });

  it("says when the copy has no such order, with the way back", () => {
    render(<OrderMissing number="10999" />);
    expect(screen.getByRole("heading", { level: 1, name: "Order #10999 isn't in your demo copy." })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to orders" })).toHaveAttribute("href", "/dashboard/demo/orders");
  });
});
