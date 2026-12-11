// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  hasInventoryFilters,
  inventoryHref,
  inventorySearch,
  parseInventoryParams,
  withoutInventoryFilters,
} from "@/features/dashboard/params";

describe("the inventory list's URL", () => {
  it("defaults everything that is missing", () => {
    expect(parseInventoryParams({})).toEqual({ q: "", category: null, lowOnly: false, sort: "cover" });
  });

  it("reads the search, category, running-low switch and sort", () => {
    expect(parseInventoryParams({ low: "1", sort: "name", category: "Pens", q: " gel " })).toEqual({
      q: "gel",
      category: "Pens",
      lowOnly: true,
      sort: "name",
    });
  });

  it("drops what it doesn't know", () => {
    expect(parseInventoryParams({ sort: "price", low: "yes" })).toMatchObject({ sort: "cover", lowOnly: false });
    expect(parseInventoryParams({ q: "x".repeat(5000) }).q).toHaveLength(100);
    expect(parseInventoryParams({ category: "  " }).category).toBeNull();
    expect(parseInventoryParams({ category: "y".repeat(500) }).category).toHaveLength(100);
  });

  it("writes the URL back without defaults, and clears every filter but the sort", () => {
    const params = parseInventoryParams({ q: "gel", category: "Pens", low: "1", sort: "stock" });
    expect(inventorySearch(parseInventoryParams({}))).toBe("");
    expect(inventorySearch(params)).toBe("?q=gel&category=Pens&low=1&sort=stock");
    expect(inventoryHref(params, { lowOnly: false })).toBe("/dashboard/demo/inventory?q=gel&category=Pens&sort=stock");
    expect(inventoryHref(withoutInventoryFilters(params))).toBe("/dashboard/demo/inventory?sort=stock");
    expect(hasInventoryFilters(params)).toBe(true);
    expect(hasInventoryFilters(parseInventoryParams({ sort: "name" }))).toBe(false);
  });
});
