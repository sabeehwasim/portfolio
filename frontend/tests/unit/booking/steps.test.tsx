import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Steps } from "@/features/booking/components/Steps";

describe("the booking steps", () => {
  it("marks the current step and links back to the steps already done", () => {
    render(<Steps current={3} hrefs={["/booking/demo", "/booking/demo?service=1", null, null]} />);
    const steps = screen.getByRole("list", { name: "Booking steps" });
    expect(steps.querySelector("[aria-current='step']")).toHaveTextContent("Time");
    expect(screen.getByRole("link", { name: /Service/ })).toHaveAttribute("href", "/booking/demo");
    expect(screen.getByRole("link", { name: /Stylist/ })).toHaveAttribute("href", "/booking/demo?service=1");
    expect(screen.queryByRole("link", { name: /Details/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Time/ })).not.toBeInTheDocument();
  });
});
