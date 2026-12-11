import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ORDER_STATUSES } from "@/db/schema/order-statuses";
import { ReportsView } from "@/features/dashboard/components/ReportsView";
import type { ReportData } from "@/features/dashboard/metrics";

const CENTS = [0, 12000, 8000, 0, 10000, 0, 5000];
const GHOSTS = [3000, 0, 9000, 4000, 0, 6000, 3000];
const STATUS_COUNTS = [3, 1, 0, 1, 1];

const REPORT: ReportData = {
  days: 7,
  revenue: { current: 35000, previous: 18600, changePct: 88 },
  orders: { current: 4, previous: 2, changePct: 100 },
  averageOrder: { current: 8750, previous: 9300, changePct: -6 },
  byDay: CENTS.map((cents, i) => ({ date: `2026-12-${String(5 + i).padStart(2, "0")}`, cents, ghostCents: GHOSTS[i] })),
  topProducts: [
    { productId: 3, name: "Dot Grid Notebook A5", variant: "Clay", colour: "#B86F52", cents: 18000 },
    { productId: 1, name: "2027 Weekly Planner", variant: "Sage", colour: "#8FA98A", cents: 12000 },
    { productId: 2, name: "Gel Pen 0.5", variant: "Black", colour: "#23262B", cents: 5000 },
  ],
  byStatus: ORDER_STATUSES.map((status, i) => ({ status, count: STATUS_COUNTS[i] })),
};

/** A tile is the section its heading names. */
function tile(name: string): HTMLElement {
  const section = screen.getByRole("heading", { name }).closest("section");
  if (!section) throw new Error(`no section for ${name}`);
  return section;
}

describe("Reports", () => {
  it("shows each figure with its change on the previous period, and the dates it covers", () => {
    render(<ReportsView report={REPORT} />);
    expect(screen.getByRole("heading", { level: 1, name: "Reports" })).toBeInTheDocument();
    expect(screen.getByText("Dec 5 to Dec 11")).toBeInTheDocument();

    expect(within(tile("Revenue")).getByText("$350")).toBeInTheDocument();
    expect(within(tile("Revenue")).getByText("Up 88% on the previous 7 days")).toBeInTheDocument();
    expect(within(tile("Orders")).getByText("4")).toBeInTheDocument();
    expect(within(tile("Orders")).getByText("Up 100% on the previous 7 days")).toBeInTheDocument();
    expect(within(tile("Average order value")).getByText("$87.50")).toBeInTheDocument();
    expect(within(tile("Average order value")).getByText("Down 6% on the previous 7 days")).toBeInTheDocument();
  });

  it("draws revenue per day as an image, with its values in a table", () => {
    render(<ReportsView report={REPORT} />);
    expect(screen.getByRole("img", { name: "Revenue per day, last 7 days" })).toBeInTheDocument();

    const rows = within(screen.getByRole("table", { name: "Revenue per day" })).getAllByRole("row");
    expect(rows).toHaveLength(8);
    expect(within(rows[0]).getAllByRole("columnheader").map((cell) => cell.textContent)).toEqual([
      "Day",
      "Revenue",
      "7 days earlier",
    ]);
    expect(within(rows[7]).getByRole("rowheader")).toHaveTextContent("Fri, Dec 11");
    expect(within(rows[7]).getAllByRole("cell").map((cell) => cell.textContent)).toEqual(["$50.00", "$30.00"]);
  });

  it("marks the chosen period and links to the other", () => {
    const { unmount } = render(<ReportsView report={REPORT} />);
    expect(screen.getByRole("link", { name: "7 days" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "30 days" })).not.toHaveAttribute("aria-current");
    expect(screen.getByRole("link", { name: "30 days" })).toHaveAttribute("href", "/dashboard/demo/reports?period=30");
    unmount();

    render(<ReportsView report={{ ...REPORT, days: 30 }} />);
    expect(screen.getByRole("link", { name: "30 days" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "7 days" })).toHaveAttribute("href", "/dashboard/demo/reports");
  });

  it("lists the top products by revenue and the orders in each status", () => {
    render(<ReportsView report={REPORT} />);
    const top = within(screen.getByRole("list", { name: "Top products" })).getAllByRole("listitem");
    expect(top).toHaveLength(3);
    expect(within(top[0]).getByText("Dot Grid Notebook A5")).toBeInTheDocument();
    expect(within(top[0]).getByText("Clay")).toBeInTheDocument();
    expect(within(top[0]).getByText("$180.00")).toBeInTheDocument();

    const statuses = within(screen.getByRole("list", { name: "Orders by status" })).getAllByRole("listitem");
    expect(statuses).toHaveLength(5);
    expect(within(statuses[0]).getByText("To pack")).toBeInTheDocument();
    expect(within(statuses[0]).getByText("3")).toBeInTheDocument();
    expect(within(statuses[4]).getByText("Refunded")).toBeInTheDocument();
  });

  it("draws a period with no sales without broken numbers", () => {
    const quiet: ReportData = {
      ...REPORT,
      revenue: { current: 0, previous: 0, changePct: null },
      orders: { current: 0, previous: 0, changePct: null },
      averageOrder: { current: 0, previous: 0, changePct: null },
      byDay: REPORT.byDay.map((day) => ({ ...day, cents: 0, ghostCents: 0 })),
      topProducts: [],
    };
    const { container } = render(<ReportsView report={quiet} />);
    expect(container.innerHTML).not.toContain("NaN");
    expect(within(tile("Revenue")).getByText("Nothing to compare with the previous 7 days")).toBeInTheDocument();
    expect(screen.getByText("No sales in these 7 days.")).toBeInTheDocument();
  });
});
