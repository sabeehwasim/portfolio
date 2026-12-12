import { describe, expect, it } from "vitest";
import { ALL_BOOKS, CATEGORIES, findCategory, maxPages } from "@/features/scraper/categories";

const category = (slug: string) => {
  const found = findCategory(slug);
  if (!found) throw new Error(`No category ${slug}`);
  return found;
};

describe("the shop's categories", () => {
  it("has 47 categories plus All books, 1,000 books in all but the three left out", () => {
    expect(ALL_BOOKS).toEqual({ slug: "all", name: "All books", books: 1000, pages: 50 });
    expect(CATEGORIES).toHaveLength(47);
    expect(new Set(CATEGORIES.map((c) => c.slug)).size).toBe(47);
    // Left out: the shop's placeholders "Default" (152 books) and "Add a comment" (67), and "Erotica" (1).
    expect(CATEGORIES.reduce((sum, c) => sum + c.books, 0)).toBe(1000 - 152 - 67 - 1);
    for (const name of ["Default", "Add a comment", "Erotica"]) {
      expect(CATEGORIES.map((c) => c.name)).not.toContain(name);
    }
  });

  it("limits pages to 5 or the category's own", () => {
    expect(maxPages(ALL_BOOKS)).toBe(5);
    expect(maxPages(category("travel_2"))).toBe(1);
    expect(maxPages(category("sequential-art_5"))).toBe(4);
    expect(maxPages(category("nonfiction_13"))).toBe(5);
  });

  it("finds a category by its slug, All books included", () => {
    expect(findCategory("all")).toBe(ALL_BOOKS);
    expect(findCategory("mystery_3")?.name).toBe("Mystery");
    expect(findCategory("default_15")).toBeUndefined();
    expect(findCategory("Travel")).toBeUndefined();
  });
});
