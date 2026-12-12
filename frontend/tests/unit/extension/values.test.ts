import { afterAll, describe, expect, it } from "vitest";
import { loadPageScripts, resetPageScripts } from "./load";

const { parseNumber } = loadPageScripts("values").values;
afterAll(() => resetPageScripts());

describe("reading numbers", () => {
  it.each([
    ["1234", 1234, "0"], ["1,234", 1234, "#,##0"], ["1,234.5", 1234.5, "#,##0.0"], ["-12", -12, "0"], ["−12", -12, "0"],
    [".5", 0.5, "0.0"], ["0", 0, "0"], ["0.25", 0.25, "0.00"],
    ["£1,234.50", 1234.5, '"£"#,##0.00'], ["$12", 12, '"$"#,##0'], ["€0.99", 0.99, '"€"#,##0.00'], ["-£5.00", -5, '"£"#,##0.00'],
    ["12%", 0.12, "0%"], ["12.5%", 0.125, "0.0%"], ["1.1%", 0.011, "0.0%"], ["  42  ", 42, "0"],
    ["123456789012345", 123456789012345, "0"],
  ])("%s is a number", (text, value, format) => expect(parseNumber(text)).toEqual({ value, format }));

  it.each([
    "", "007", "3,50", "1.234,5", "1 234", "12,34,567", "(1,234.00)", "1e5", "+44 20 7946 0000", "12/03/2027",
    "£", "-", "%", "£12%", "+12", "1,234.", "DW-0042", "=SUM(A1:A3)", "12 kg",
    // More digits than a spreadsheet keeps: an account or card number would come back changed.
    "1234567890123456", "0.1234567890123456",
  ])("%s stays text", (text) => expect(parseNumber(text)).toBeNull());

  it("keeps the value exact for long decimals", () => {
    expect(parseNumber("1234.5678")).toEqual({ value: 1234.5678, format: "0.0000" });
  });

  it("reads minus zero as zero", () => {
    expect(Object.is(parseNumber("-0")?.value, 0)).toBe(true);
  });
});
