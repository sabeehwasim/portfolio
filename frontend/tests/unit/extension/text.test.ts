import { afterAll, describe, expect, it } from "vitest";
import { loadPageScripts, resetPageScripts } from "./load";

const { text } = loadPageScripts("values", "text");
afterAll(() => resetPageScripts());

describe("CSV", () => {
  it("CSV starts with a byte-order mark, ends rows with CRLF and quotes per RFC 4180", () => {
    expect(text.toCsv([["a", "b,c"], ['say "hi"', "line\nbreak"]]))
      .toBe('\uFEFFa,"b,c"\r\n"say ""hi""","line\nbreak"\r\n');
  });

  it("formula-like cells get an apostrophe in CSV, numbers don't", () => {
    expect(text.toCsv([["=SUM(A1)", "+44 20", "@x", "-12", "\tx", "-£5.00", "\rx", "a=b"]]))
      .toBe("\uFEFF'=SUM(A1),'+44 20,'@x,-12,\"'\tx\",-£5.00,\"'\rx\",a=b\r\n");
  });

  it("a sign on its own and a plus before a number can't run, so they keep their text", () => {
    // "-" is the usual "no value"; "+12" a goal difference. Neither is a formula, and an apostrophe would show.
    expect(["-", "+", "+12", "+3.5%", "+£4.20", "+1,234"].map(text.defuse)).toEqual(["-", "+", "+12", "+3.5%", "+£4.20", "+1,234"]);
    // A plus before anything else still could.
    expect(["+12+cmd|' /C calc'!A0", "+-12", "+A1", "--1", "-+1", "+ 12"].map(text.defuse))
      .toEqual(["'+12+cmd|' /C calc'!A0", "'+-12", "'+A1", "'--1", "'-+1", "'+ 12"]);
  });
});

describe("copied text", () => {
  it("copied text is tab-separated with CRLF rows; tabs and line breaks in a cell become spaces", () => {
    expect(text.toTsv([["a", "b\tc"], ["line\nbreak", 'say "hi"'], ["", "x"]]))
      .toBe('a\tb c\r\nline break\tsay "hi"\r\n\tx');
  });

  it("a copied cell that starts with a double quote is quoted, so the paste keeps the grid", () => {
    // Pasted text with a leading quote opens a quoted cell: unquoted, it would swallow the cells after it.
    expect(text.toTsv([['"Best" seller', "x"], ['"', "y"], ['say "hi"', "z"]]))
      .toBe('"""Best"" seller"\tx\r\n""""\ty\r\nsay "hi"\tz');
  });

  it("formula-like cells are defused in copied text too", () => {
    expect(text.toTsv([["=1+1", "-12", "@sum", "+44 20 7946 0000"]])).toBe("'=1+1\t-12\t'@sum\t'+44 20 7946 0000");
  });
});
