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
    expect(text.toCsv([["=SUM(A1)", "+44 20", "@x", "-12", "-", "\tx", "-£5.00", "\rx", "a=b"]]))
      .toBe("\uFEFF'=SUM(A1),'+44 20,'@x,-12,'-,\"'\tx\",-£5.00,\"'\rx\",a=b\r\n");
  });
});

describe("copied text", () => {
  it("copied text is tab-separated with CRLF rows; tabs and line breaks in a cell become spaces", () => {
    expect(text.toTsv([["a", "b\tc"], ["line\nbreak", 'say "hi"'], ["", "x"]]))
      .toBe('a\tb c\r\nline break\tsay "hi"\r\n\tx');
  });

  it("formula-like cells are defused in copied text too", () => {
    expect(text.toTsv([["=1+1", "-12", "@sum", "+44 20 7946 0000"]])).toBe("'=1+1\t-12\t'@sum\t'+44 20 7946 0000");
  });
});
