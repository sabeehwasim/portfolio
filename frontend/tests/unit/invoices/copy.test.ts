import { describe, expect, it } from "vitest";
import { STARTING_UP, STATUS_LABEL, summaryText } from "@/features/invoices/copy";

describe("summaryText", () => {
  it.each([
    [{ read: 5, check: 1, partlyRead: 0, notRead: 0 }, "6 invoices: 5 read, 1 to check"],
    [{ read: 0, check: 0, partlyRead: 1, notRead: 0 }, "1 invoice: 1 partly read"],
    [{ read: 0, check: 0, partlyRead: 0, notRead: 2 }, "2 invoices: 2 not read"],
    [{ read: 1, check: 1, partlyRead: 1, notRead: 1 }, "4 invoices: 1 read, 1 to check, 1 partly read, 1 not read"],
  ])("%o → %s", (summary, expected) => {
    expect(summaryText(summary)).toBe(expected);
  });
});

describe("the words", () => {
  it("name each status and the slow first run", () => {
    expect(STATUS_LABEL).toEqual({ read: "Read", check: "Check", partly_read: "Partly read", not_read: "Not read" });
    expect(STARTING_UP).toBe("The converter is starting up. The first run can take up to 15 seconds.");
  });
});
