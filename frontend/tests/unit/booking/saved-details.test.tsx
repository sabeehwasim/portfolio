import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ForgetDetails } from "@/features/booking/components/ForgetDetails";
import { ResetButton } from "@/features/booking/components/ResetButton";

vi.mock("@/features/booking/actions", () => ({
  openDemoAction: vi.fn(async () => ({ status: "idle" })),
  resetDemoAction: vi.fn(async () => ({ status: "idle" })),
}));

const KEY = "fernlow-details";
const TYPED = JSON.stringify({ name: "Ada Ashby", email: "ada@example.com", phone: "", note: "" });

afterEach(() => sessionStorage.clear());

describe("the details kept in the tab for a second try", () => {
  it("are forgotten once the booking is made", () => {
    sessionStorage.setItem(KEY, TYPED);
    render(<ForgetDetails />);
    expect(sessionStorage.getItem(KEY)).toBeNull();
  });

  it("are forgotten when the demo data is reset", () => {
    sessionStorage.setItem(KEY, TYPED);
    render(<ResetButton />);
    const reset = screen.getByRole("button", { name: "Reset", hidden: true });
    fireEvent.submit(reset.closest("form")!);
    expect(sessionStorage.getItem(KEY)).toBeNull();
  });
});
