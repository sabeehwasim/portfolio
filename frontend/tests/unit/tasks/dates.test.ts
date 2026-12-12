import { describe, expect, it } from "vitest";
import { dueText, localToday } from "@/features/tasks/dates";

describe("due dates on cards", () => {
  it("says when a card is due, in words", () => {
    expect(dueText("2026-12-11", "2026-12-12")).toBe("Overdue · 11 Dec");
    expect(dueText("2026-12-12", "2026-12-12")).toBe("Due today");
    expect(dueText("2026-12-14", "2026-12-12")).toBe("Due Mon 14 Dec");
    expect(dueText("2027-01-08", "2026-12-12")).toBe("Due Fri 8 Jan");
  });

  it("reads today from the visitor's own clock", () => {
    expect(localToday(new Date(2026, 11, 3, 23, 30))).toBe("2026-12-03");
    expect(localToday(new Date(2027, 0, 1, 0, 5))).toBe("2027-01-01");
  });
});
