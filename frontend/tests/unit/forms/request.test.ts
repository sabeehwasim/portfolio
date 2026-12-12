// @vitest-environment node
import { describe, expect, it } from "vitest";
import { CATALOG } from "@/features/dashboard/data/catalog";
import {
  CONDITIONS,
  HEADER,
  ITEMS,
  QUANTITIES,
  REASONS,
  RETURN_MESSAGES,
  WANTS,
  alertText,
  checkReturn,
  checkReturnField,
  newReference,
  sheetRow,
  tidyOrder,
} from "@/features/forms/request";

const COMPLETE = {
  order: "DW-10482",
  item: "NBK-DOT-A5-BLACK",
  quantity: "1",
  reason: "damaged",
  condition: "damaged",
  wants: "refund",
};

describe("the choices", () => {
  it("offers eight of Dotwell's products by name and variant", () => {
    expect(ITEMS).toHaveLength(8);
    for (const item of ITEMS) {
      const product = CATALOG.find((entry) => entry.sku === item.sku);
      expect(item.label).toBe(`${product?.name}, ${product?.variant}`);
    }
    expect(ITEMS).toContainEqual({ sku: "NBK-DOT-A5-BLACK", label: "Dot Grid Notebook A5, Black" });
  });

  it("has the spec's words for each choice and the sheet's header", () => {
    expect(REASONS.damaged).toBe("Arrived damaged");
    expect(Object.values(CONDITIONS)).toEqual(["Unopened", "Opened, not used", "Used", "Damaged"]);
    expect(Object.values(WANTS)).toEqual(["A refund", "An exchange", "Store credit"]);
    expect(QUANTITIES).toEqual([1, 2, 3, 4, 5]);
    expect(HEADER).toEqual(["Received (UTC)", "Reference", "Order", "Item", "Qty", "Reason", "Condition", "Wants"]);
  });
});

describe("tidyOrder", () => {
  it("tidies order numbers", () => {
    expect(["dw10482", " DW 10482 ", "Dw-10482", "10482"].map(tidyOrder)).toEqual([
      "DW-10482",
      "DW-10482",
      "DW-10482",
      "DW-10482",
    ]);
  });

  it("leaves anything else as it was typed, trimmed", () => {
    expect(tidyOrder("  my order  ")).toBe("my order");
    expect(tidyOrder("DW-1048")).toBe("DW-1048");
  });
});

describe("checkReturn", () => {
  it("accepts a complete request and tidies it", () => {
    expect(checkReturn({ ...COMPLETE, order: " dw 10482 " })).toEqual({
      ok: true,
      data: {
        order: "DW-10482",
        item: "NBK-DOT-A5-BLACK",
        quantity: 1,
        reason: "damaged",
        condition: "damaged",
        wants: "refund",
      },
    });
  });

  it("names every missing field", () => {
    expect(checkReturn({})).toEqual({
      ok: false,
      errors: {
        order: RETURN_MESSAGES.order,
        item: RETURN_MESSAGES.item,
        quantity: RETURN_MESSAGES.quantity,
        reason: RETURN_MESSAGES.reason,
        condition: RETURN_MESSAGES.condition,
        wants: RETURN_MESSAGES.wants,
      },
    });
  });

  it("words each problem plainly", () => {
    expect(RETURN_MESSAGES).toEqual({
      order: "Enter your order number.",
      orderShape: "Order numbers are DW and five digits, like DW-10482.",
      item: "Choose the item you're returning.",
      quantity: "Choose how many you're returning, from 1 to 5.",
      reason: "Choose a reason for the return.",
      condition: "Choose the item's condition.",
      wants: "Choose a refund, an exchange or store credit.",
    });
  });

  it.each([
    ["order", "DW-1048", RETURN_MESSAGES.orderShape],
    ["order", "DW-104821", RETURN_MESSAGES.orderShape],
    ["order", "AB-10482", RETURN_MESSAGES.orderShape],
    ["order", "  ", RETURN_MESSAGES.order],
    ["quantity", "0", RETURN_MESSAGES.quantity],
    ["quantity", "6", RETURN_MESSAGES.quantity],
    ["quantity", "1.5", RETURN_MESSAGES.quantity],
    ["item", "PEN-GEL-05-BLUE", RETURN_MESSAGES.item],
    ["reason", "bored", RETURN_MESSAGES.reason],
    ["condition", "new", RETURN_MESSAGES.condition],
    ["wants", "cash", RETURN_MESSAGES.wants],
  ])("refuses a %s of %j", (field, value, message) => {
    expect(checkReturn({ ...COMPLETE, [field]: value })).toEqual({ ok: false, errors: { [field]: message } });
  });

  it.each([
    ["order", "DW-00000"],
    ["order", "DW-99999"],
    ["quantity", "5"],
    ["quantity", 1],
  ])("accepts a %s of %j", (field, value) => {
    expect(checkReturn({ ...COMPLETE, [field]: value }).ok).toBe(true);
  });

  it("checks one field as the visitor leaves it", () => {
    expect(checkReturnField("order", "dw10482")).toBeNull();
    expect(checkReturnField("order", "DW-1")).toBe(RETURN_MESSAGES.orderShape);
    expect(checkReturnField("quantity", "9")).toBe(RETURN_MESSAGES.quantity);
    expect(checkReturnField("wants", "")).toBe(RETURN_MESSAGES.wants);
  });
});

describe("newReference", () => {
  it("makes references without look-alike characters", () => {
    for (let i = 0; i < 1000; i += 1) expect(newReference()).toMatch(/^RT-[2-9A-HJ-NP-Z]{6}$/);
  });

  it("spreads every byte over all 32 characters", () => {
    expect(newReference(() => new Uint8Array([0, 1, 2, 3, 30, 31]))).toBe("RT-2345YZ");
    expect(newReference(() => new Uint8Array([32, 255, 7, 8, 9, 10]))).toBe("RT-2Z9ABC");
  });
});

describe("the row and the alert", () => {
  const request = {
    order: "DW-10482",
    item: "NBK-DOT-A5-BLACK",
    quantity: 1,
    reason: "damaged",
    condition: "damaged",
    wants: "refund",
  } as const;

  it("builds the row and the alert text", () => {
    expect(sheetRow(request, "RT-7K2M9Q", new Date("2026-12-12T17:42:59Z"))).toEqual([
      "2026-12-12 17:42",
      "RT-7K2M9Q",
      "DW-10482",
      "Dot Grid Notebook A5, Black",
      "1",
      "Arrived damaged",
      "Damaged",
      "A refund",
    ]);
    expect(alertText(request, "RT-7K2M9Q")).toBe(
      "Return RT-7K2M9Q · DW-10482 · 1 × Dot Grid Notebook A5, Black · Arrived damaged · Damaged · wants a refund",
    );
  });

  it("says what the visitor wants in lower case", () => {
    expect(alertText({ ...request, quantity: 2, wants: "credit" }, "RT-7K2M9Q")).toMatch(/· 2 × .* · wants store credit$/);
    expect(alertText({ ...request, wants: "exchange" }, "RT-7K2M9Q")).toMatch(/wants an exchange$/);
  });
});
