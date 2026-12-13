import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { HoursEditor } from "@/features/booking/components/HoursEditor";

const span = (starts: number, ends: number) => ({ starts: starts * 60, ends: ends * 60 });
const WEEK = [span(9, 18), span(9, 18), span(9, 18), span(9, 20), span(9, 20), span(9, 17), null];
const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

describe("the hours editor", () => {
  it("offers times in 15-minute steps from 6:00 AM to 10:00 PM", () => {
    render(<HoursEditor kind="studio" hours={WEEK} error={null} />);
    const monday = within(screen.getByRole("group", { name: "Monday" }));
    const opens = monday.getByRole("combobox", { name: "Opens" });
    const options = within(opens).getAllByRole("option").map((o) => o.textContent);
    expect(options).toHaveLength(65);
    expect(options.slice(0, 2)).toEqual(["6:00 AM", "6:15 AM"]);
    expect(options.at(-1)).toBe("10:00 PM");
    expect(opens).toHaveValue("540");
    expect(monday.getByRole("combobox", { name: "Closes" })).toHaveValue("1080");
  });

  it("has a Closed choice for every day, which turns that day's times off", async () => {
    render(<HoursEditor kind="studio" hours={WEEK} error={null} />);
    for (const day of DAYS) {
      expect(within(screen.getByRole("group", { name: day })).getByRole("radio", { name: "Closed" })).toBeInTheDocument();
    }
    const sunday = within(screen.getByRole("group", { name: "Sunday" }));
    expect(sunday.getByRole("radio", { name: "Closed" })).toBeChecked();
    expect(sunday.getByRole("combobox", { name: "Opens" })).toBeDisabled();
    const monday = within(screen.getByRole("group", { name: "Monday" }));
    await userEvent.setup().click(monday.getByRole("radio", { name: "Closed" }));
    expect(monday.getByRole("combobox", { name: "Closes" })).toBeDisabled();
  });

  it("calls a stylist's free day Off, and names the fields the actions read", () => {
    const { container } = render(<HoursEditor kind="stylist" hours={WEEK} error={null} />);
    const sunday = within(screen.getByRole("group", { name: "Sunday" }));
    expect(sunday.getByRole("radio", { name: "Off" })).toBeChecked();
    expect(container.querySelector('input[name="works-0"][value="on"]')).toBeChecked();
    expect(container.querySelector('select[name="starts-0"]')).toHaveValue("540");
    expect(container.querySelector('select[name="ends-0"]')).toHaveValue("1080");
  });

  it("shows a day's problem under that day", () => {
    render(<HoursEditor kind="studio" hours={WEEK} error={{ field: "hours-2", message: "Make the end time later than the start time." }} />);
    expect(screen.getByRole("group", { name: "Wednesday" })).toHaveAccessibleDescription(
      "Make the end time later than the start time.",
    );
  });
});
