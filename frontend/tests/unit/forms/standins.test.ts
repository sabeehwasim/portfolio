// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest";
import { resetStandIns, standInChat, standInSheet } from "@/features/forms/standins";

beforeEach(() => {
  resetStandIns();
});

describe("the stand-in sheet", () => {
  it("numbers rows from 2, under the header, and counts the rows above each", async () => {
    expect(await standInSheet.appendRow(["a"])).toEqual({ row: 2 });
    expect(await standInSheet.appendRow(["b"])).toEqual({ row: 3 });
    expect(standInSheet.rowsBefore(2)).toBe(0);
    expect(standInSheet.rowsBefore(3)).toBe(1);
    expect(standInSheet.rows()).toEqual([["a"], ["b"]]);
  });

  it("keeps the latest 500 rows and numbers on", async () => {
    for (let i = 1; i <= 500; i += 1) await standInSheet.appendRow([String(i)]);
    expect(await standInSheet.appendRow(["501"])).toEqual({ row: 502 });
    expect(standInSheet.rows()).toHaveLength(500);
    expect(standInSheet.rows()[0]).toEqual(["2"]);
  });
});

describe("the stand-in chat", () => {
  it("keeps what it was sent", async () => {
    expect(await standInChat.send("Return RT-7K2M9Q")).toEqual({ sent: true, at: expect.any(Date) });
    expect(standInChat.messages()).toEqual(["Return RT-7K2M9Q"]);
  });
});

describe("resetStandIns", () => {
  it("starts both again empty", async () => {
    await standInSheet.appendRow(["a"]);
    await standInChat.send("Return RT-7K2M9Q");
    resetStandIns();
    expect(standInSheet.rows()).toEqual([]);
    expect(standInChat.messages()).toEqual([]);
    expect(await standInSheet.appendRow(["b"])).toEqual({ row: 2 });
  });
});
