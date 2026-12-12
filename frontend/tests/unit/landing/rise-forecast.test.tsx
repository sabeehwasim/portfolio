import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RiseForecast } from "@/features/landing/components/RiseForecast";

// Testing Library collapses every space, no-break ones included, before comparing text; forecast.test.ts pins the
// no-break spaces themselves.
const nb = (text: string) => text.replace(/~/g, " ");
const DEFAULT = nb("At 22~°C, fed 1:1:1, your starter should peak in about 5~h 30~min at 2.1× its height.");
const PEAKED = nb("Your starter peaked at 2.1× after 5~h 30~min. Time to bake.");

function prefersReducedMotion(reduce: boolean) {
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query: string) => ({
      matches: reduce && query === "(prefers-reduced-motion: reduce)",
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
}

beforeEach(() => prefersReducedMotion(false));

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("the rise forecast panel", () => {
  it("states the default forecast", () => {
    render(<RiseForecast />);
    expect(screen.getByRole("status")).toHaveTextContent(DEFAULT);
    const slider = screen.getByRole("slider", { name: "Kitchen temperature" });
    expect(slider).toHaveValue("22");
    expect(slider).toHaveAttribute("aria-valuetext", "22\u00a0°C");
    expect(screen.getByRole("radio", { name: "1:1:1" })).toBeChecked();
  });

  it("answers the controls", async () => {
    const user = userEvent.setup();
    render(<RiseForecast />);
    fireEvent.change(screen.getByRole("slider", { name: "Kitchen temperature" }), { target: { value: "30" } });
    await user.click(screen.getByRole("radio", { name: "1:5:5" }));
    expect(screen.getByRole("status")).toHaveTextContent(
      nb("At 30~°C, fed 1:5:5, your starter should peak in about 5~h 40~min at 2.5× its height."),
    );
  });

  it("with reduced motion, shows the peak at once", () => {
    prefersReducedMotion(true);
    render(<RiseForecast />);
    expect(screen.getByText(PEAKED)).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "A jar of starter at 2.1 times its starting height" })).toBeInTheDocument();
  });

  it("otherwise plays the rise once, then shows the peak", async () => {
    vi.useFakeTimers({ toFake: ["requestAnimationFrame", "cancelAnimationFrame", "performance", "Date"] });
    render(<RiseForecast />);
    expect(screen.queryByText(PEAKED)).not.toBeInTheDocument();
    expect(screen.getByRole("img", { name: "A jar of starter at 1.0 times its starting height" })).toBeInTheDocument();
    await act(async () => {
      vi.advanceTimersByTime(2_500);
    });
    expect(screen.getByText(PEAKED)).toBeInTheDocument();
  });
});
