// @vitest-environment node
import { describe, expect, it } from "vitest";
import { orderSearch, ordersHref, parseOrderParams, searchParamsOf, withoutFilters } from "@/features/dashboard/params";

describe("the orders list's URL", () => {
  it("defaults everything that is missing", () => {
    expect(parseOrderParams({})).toEqual({ q: "", statuses: [], placed: "all", sort: "newest", page: 1 });
  });

  it("reads filters, keeping known statuses in their usual order", () => {
    expect(
      parseOrderParams({ status: ["to_pack", "bogus", "packed"], placed: "7d", sort: "total", page: "3", q: "  ada " }),
    ).toEqual({ q: "ada", statuses: ["to_pack", "packed"], placed: "7d", sort: "total", page: 3 });
    expect(parseOrderParams({ status: ["refunded", "to_pack", "refunded"] }).statuses).toEqual(["to_pack", "refunded"]);
    expect(parseOrderParams({ status: "shipped" }).statuses).toEqual(["shipped"]);
  });

  it("turns hand-edited values into defaults", () => {
    for (const page of ["0", "-2", "abc", "1.5", "", "1e3", "99999999999999999999"]) {
      expect(parseOrderParams({ page }).page).toBe(1);
    }
    expect(parseOrderParams({ sort: "drop table", placed: "forever" })).toMatchObject({ sort: "newest", placed: "all" });
    expect(parseOrderParams({ q: "x".repeat(5000) }).q).toHaveLength(100);
    expect(parseOrderParams({ q: ["first", "second"], page: ["2", "9"] })).toMatchObject({ q: "first", page: 2 });
  });

  it("writes a search string without the defaults", () => {
    expect(orderSearch(parseOrderParams({ status: "packed", page: "2" }), { page: 3 })).toBe("?status=packed&page=3");
    expect(orderSearch(parseOrderParams({}))).toBe("");
    expect(
      orderSearch(parseOrderParams({ status: ["refunded", "to_pack"], q: "Ada Lee", placed: "30d", sort: "ship-by" })),
    ).toBe("?q=Ada+Lee&status=to_pack&status=refunded&placed=30d&sort=ship-by");
    expect(orderSearch(parseOrderParams({ page: "4" }), { statuses: ["packed"], page: 1 })).toBe("?status=packed");
  });

  it("reads the browser's search params the same way", () => {
    const search = new URLSearchParams("status=packed&q=ada&status=to_pack&page=2");
    expect(parseOrderParams(searchParamsOf(search))).toEqual({
      q: "ada",
      statuses: ["to_pack", "packed"],
      placed: "all",
      sort: "newest",
      page: 2,
    });
  });

  it("links to the list with a change, or with every filter cleared but the sort", () => {
    const params = parseOrderParams({ q: "ada", status: "packed", placed: "7d", sort: "total", page: "2" });
    expect(ordersHref(params, { page: 3 })).toBe("/dashboard/demo/orders?q=ada&status=packed&placed=7d&sort=total&page=3");
    expect(ordersHref(withoutFilters(params))).toBe("/dashboard/demo/orders?sort=total");
    expect(ordersHref(withoutFilters(parseOrderParams({ status: "packed", page: "4" })))).toBe("/dashboard/demo/orders");
  });
});
