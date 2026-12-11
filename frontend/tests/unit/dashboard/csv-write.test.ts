// @vitest-environment node
import { describe, expect, it } from "vitest";
import { csvFilename, inventoryCsv, ordersCsv, toCsv } from "@/features/dashboard/csv/write";

describe("CSV files", () => {
  it("quotes cells the way spreadsheets expect", () => {
    expect(toCsv(["a", "b"], [["x,y", 'say "hi"'], ["line\nbreak", 3]])).toBe(
      '﻿a,b\r\n"x,y","say ""hi"""\r\n"line\nbreak",3\r\n',
    );
  });

  it("keeps spreadsheets from running text as a formula", () => {
    expect(toCsv(["name"], [["=HYPERLINK(1)"], ["+1"], ["-x"], ["@a"]])).toBe(
      "﻿name\r\n'=HYPERLINK(1)\r\n'+1\r\n'-x\r\n'@a\r\n",
    );
    expect(toCsv(["text"], [["\tx"], ["\rx"]])).toBe("﻿text\r\n'\tx\r\n\"'\rx\"\r\n");
    expect(toCsv(["number"], [[-5]])).toBe("﻿number\r\n-5\r\n");
  });

  it("names the file by the store's date", () => {
    expect(csvFilename("orders", new Date("2026-12-11T03:30:00Z"))).toBe("dotwell-orders-2026-12-10.csv");
    expect(csvFilename("inventory", new Date("2026-12-11T17:00:00Z"))).toBe("dotwell-inventory-2026-12-11.csv");
  });

  it("writes orders in the store's local time, with dollars and status words", () => {
    const csv = ordersCsv([
      {
        number: 10404,
        placedAt: new Date("2026-12-09T03:10:00Z"),
        customerName: "Willa Quintero",
        shipCity: "Portland, OR",
        itemCount: 5,
        totalCents: 4150,
        status: "to_pack",
        shipBy: "2026-12-10",
      },
    ]);
    expect(csv).toBe(
      "﻿order,placed,customer,city,items,total,status,ship_by\r\n" +
        '10404,2026-12-08 22:10,Willa Quintero,"Portland, OR",5,41.50,To pack,2026-12-10\r\n',
    );
  });

  it("writes inventory in the import's columns, so a file can go back in", () => {
    const csv = inventoryCsv([
      {
        sku: "PEN-GEL-BLACK",
        name: "Gel Pen 0.5",
        variant: "Black",
        category: "Pens",
        colour: "#23262B",
        priceCents: 450,
        stock: 12,
        reorderPoint: 10,
      },
    ]);
    expect(csv.split("\r\n")[0]).toBe("\uFEFFsku,name,variant,category,colour,price,stock,reorder_point");
    expect(csv.split("\r\n")[1]).toBe("PEN-GEL-BLACK,Gel Pen 0.5,Black,Pens,#23262B,4.50,12,10");
  });
});

