import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { TopSearch } from "@/features/dashboard/components/TopSearch";

const navigation = vi.hoisted(() => ({ pathname: "/dashboard/demo", search: new URLSearchParams() }));
vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  usePathname: () => navigation.pathname,
  useSearchParams: () => navigation.search,
}));

/** What the search form would send. */
function sent(): [string, FormDataEntryValue][] {
  return [...new FormData(screen.getByRole("search") as HTMLFormElement).entries()];
}

describe("the top bar's search", () => {
  it("starts empty and sends only the search from other pages", () => {
    navigation.pathname = "/dashboard/demo";
    navigation.search = new URLSearchParams("status=packed");
    render(<TopSearch />);
    expect(screen.getByRole("searchbox", { name: "Search orders" })).toHaveValue("");
    expect(sent()).toEqual([["q", ""]]);
  });

  it("on the orders page, shows the search and keeps the filters and sort, from the first page", () => {
    navigation.pathname = "/dashboard/demo/orders";
    navigation.search = new URLSearchParams("q=ada&status=to_pack&placed=7d&sort=total&page=3&status=packed");
    render(<TopSearch />);
    expect(screen.getByRole("searchbox", { name: "Search orders" })).toHaveValue("ada");
    expect(sent()).toEqual([
      ["q", "ada"],
      ["status", "to_pack"],
      ["status", "packed"],
      ["placed", "7d"],
      ["sort", "total"],
    ]);
  });
});
