import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { TopBarView } from "@/features/booking/components/TopBar";

const { path } = vi.hoisted(() => ({ path: { current: "/booking/demo" } }));
vi.mock("next/navigation", () => ({ usePathname: () => path.current }));

describe("Fernlow's bar", () => {
  it("marks the view the visitor is on", () => {
    path.current = "/booking/demo/calendar/K7QM4X";
    render(<TopBarView live freshEmails={0} />);
    const views = screen.getByRole("navigation", { name: "View as" });
    expect(within(views).getByRole("link", { name: "Staff" })).toHaveAttribute("aria-current", "page");
    expect(within(views).getByRole("link", { name: "Customer" })).not.toHaveAttribute("aria-current");
    expect(within(views).getByRole("link", { name: "Admin" })).not.toHaveAttribute("aria-current");
  });

  it("counts customer pages, a booking's page among them, as the customer view", () => {
    path.current = "/booking/demo/bookings/K7QM4X";
    render(<TopBarView live freshEmails={0} />);
    expect(screen.getByRole("link", { name: "Customer" })).toHaveAttribute("aria-current", "page");
  });

  it("shows the count of new emails only above zero", () => {
    path.current = "/booking/demo";
    const { rerender } = render(<TopBarView live freshEmails={0} />);
    expect(screen.getByRole("link", { name: "Sent emails" })).toBeInTheDocument();
    rerender(<TopBarView live freshEmails={2} />);
    const link = screen.getByRole("link", { name: "Sent emails, 2 new" });
    expect(link).toHaveTextContent("2");
  });

  it("shows only the logo without a live copy", () => {
    render(<TopBarView live={false} freshEmails={0} />);
    expect(screen.queryByRole("navigation", { name: "View as" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Fernlow" })).toBeInTheDocument();
  });
});
