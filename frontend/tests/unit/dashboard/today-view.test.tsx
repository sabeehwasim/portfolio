import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { FeedbackProvider } from "@/features/dashboard/components/Feedback";
import { TodayView } from "@/features/dashboard/components/TodayView";
import type { TodayData } from "@/features/dashboard/queries/today";

/** Friday noon in New York. */
const NOW = new Date("2026-12-11T17:00:00Z");

const planner = { productId: 1, name: "2027 Weekly Planner", variant: "Sage", colour: "#8fa98a" };
const pens = { productId: 15, name: "Gel Pen 0.5", variant: "Black", colour: "#23262b" };

const DATA: TodayData = {
  today: "2026-12-11",
  toPack: {
    count: 12,
    overdue: 1,
    dueToday: 1,
    rows: [
      {
        id: 70,
        number: 10070,
        customerName: "Noah Kim",
        placedAt: new Date("2026-12-08T19:44:00Z"),
        shipBy: "2026-12-10",
        items: [{ ...planner, quantity: 2 }],
      },
      {
        id: 78,
        number: 10078,
        customerName: "Hannah Brooks",
        placedAt: new Date("2026-12-09T14:47:00Z"),
        shipBy: "2026-12-11",
        items: [
          { ...planner, quantity: 1 },
          { ...pens, quantity: 3 },
        ],
      },
      {
        id: 79,
        number: 10079,
        customerName: "Tomás Rivera",
        placedAt: new Date("2026-12-10T15:21:00Z"),
        shipBy: "2026-12-12",
        items: [{ ...pens, quantity: 1 }],
      },
    ],
  },
  low: {
    count: 6,
    soon: 2,
    out: 0,
    rows: [
      { id: 1, name: "2027 Weekly Planner", variant: "Sage", sku: "PLN-WEEKLY-SAGE", colour: "#8fa98a", stock: 4, reorderPoint: 25, daysOfCover: 1.2 },
      { id: 7, name: "Dot Grid Notebook A5", variant: "Black", sku: "NBK-DOT-A5-BLACK", colour: "#23262b", stock: 9, reorderPoint: 20, daysOfCover: 6.5 },
    ],
  },
  sales: {
    thisWeekCents: 230_000,
    lastWeekCents: 200_000,
    changePct: 15,
    days: [
      { date: "2026-12-07", cents: 52_000, ghostCents: 41_000 },
      { date: "2026-12-08", cents: 47_000, ghostCents: 45_000 },
      { date: "2026-12-09", cents: 50_000, ghostCents: 39_000 },
      { date: "2026-12-10", cents: 55_000, ghostCents: 44_000 },
      { date: "2026-12-11", cents: 26_000, ghostCents: 40_000 },
      { date: "2026-12-12", cents: null, ghostCents: 48_000 },
      { date: "2026-12-13", cents: null, ghostCents: 36_000 },
    ],
  },
};

const EMPTY: TodayData = {
  ...DATA,
  toPack: { count: 0, overdue: 0, dueToday: 0, rows: [] },
  low: { count: 0, soon: 0, out: 0, rows: [] },
};

function showToday(data: TodayData) {
  render(
    <FeedbackProvider>
      <TodayView data={data} now={NOW} />
    </FeedbackProvider>,
  );
}

describe("Today's screen", () => {
  it("leads with the three cards", () => {
    showToday(DATA);
    expect(screen.getByRole("heading", { level: 1, name: "Today" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Orders to pack" })).toBeInTheDocument();
    expect(screen.getByTestId("to-pack-count")).toHaveTextContent(/^12$/);
    expect(screen.getByText("1 is overdue and 1 must ship today.")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Products running low" })).toBeInTheDocument();
    expect(screen.getByTestId("low-count")).toHaveTextContent(/^6$/);
    expect(screen.getByText("2 will sell out within 3 days at the current pace.")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Sales this week" })).toBeInTheDocument();
    expect(screen.getByText("Up 15% on last week")).toBeInTheDocument();

    const links: [string, string][] = [
      ["Start packing", "/dashboard/demo/orders?status=to_pack&sort=ship-by"],
      ["See what to reorder", "/dashboard/demo/inventory?low=1"],
      ["Open reports", "/dashboard/demo/reports"],
      ["All orders", "/dashboard/demo/orders"],
    ];
    for (const [name, href] of links) {
      expect(screen.getByRole("link", { name })).toHaveAttribute("href", href);
    }
  });

  it("says how many running-low products are already out of stock", () => {
    showToday({ ...DATA, low: { ...DATA.low, soon: 1, out: 2 } });
    expect(screen.getByText("2 are out of stock and 1 will sell out within 3 days.")).toBeInTheDocument();
  });

  it("labels ship-by in words, not colour alone", () => {
    showToday(DATA);
    expect(screen.getByText("Overdue")).toBeInTheDocument();
    expect(screen.getByText("Ship today")).toBeInTheDocument();
    expect(screen.getByText("Sat, Dec 12")).toBeInTheDocument();
  });

  it("offers a button for every order and every low product", () => {
    showToday(DATA);
    expect(screen.getAllByRole("button", { name: "Mark packed" })).toHaveLength(3);
    expect(screen.getByRole("button", { name: "Restock 2027 Weekly Planner, Sage" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Restock Dot Grid Notebook A5, Black" })).toBeInTheDocument();
    expect(screen.getByText("4 left")).toBeInTheDocument();
    expect(screen.getByText("about 1 day")).toBeInTheDocument();
  });

  it("shows the empty states", () => {
    showToday(EMPTY);
    expect(screen.getByText("All caught up.")).toBeInTheDocument();
    expect(screen.getByText("Nothing is running low.")).toBeInTheDocument();
    expect(screen.getByText("Nothing is waiting to be packed.")).toBeInTheDocument();
    expect(screen.getByText("Every product is above its reorder point.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Mark packed" })).not.toBeInTheDocument();
  });
});
