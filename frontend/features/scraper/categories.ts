/**
 * The practice bookshop's categories, as the page offers them. The list was read from the shop once (12 Dec 2026) and
 * mirrors the service's own (backend/app/scraper/site.py): a Python test reads this file and checks the two match, so
 * keep one category to a line. Left out: the shop's placeholders "Default" and "Add a comment", which would read as a
 * bug, and "Erotica", which doesn't suit a portfolio.
 */
export type ScraperCategory = { slug: string; name: string; books: number; pages: number };

/** A run reads at most five listing pages, 20 books each. */
export const MAX_PAGES = 5;
export const BOOKS_PER_PAGE = 20;
/** And keeps at most 100 books. */
export const MAX_BOOKS = 100;

export const ALL_BOOKS: ScraperCategory = { slug: "all", name: "All books", books: 1000, pages: 50 };

/** In the shop's own order. */
export const CATEGORIES: ScraperCategory[] = [
  { slug: "travel_2", name: "Travel", books: 11, pages: 1 },
  { slug: "mystery_3", name: "Mystery", books: 32, pages: 2 },
  { slug: "historical-fiction_4", name: "Historical Fiction", books: 26, pages: 2 },
  { slug: "sequential-art_5", name: "Sequential Art", books: 75, pages: 4 },
  { slug: "classics_6", name: "Classics", books: 19, pages: 1 },
  { slug: "philosophy_7", name: "Philosophy", books: 11, pages: 1 },
  { slug: "romance_8", name: "Romance", books: 35, pages: 2 },
  { slug: "womens-fiction_9", name: "Womens Fiction", books: 17, pages: 1 },
  { slug: "fiction_10", name: "Fiction", books: 65, pages: 4 },
  { slug: "childrens_11", name: "Childrens", books: 29, pages: 2 },
  { slug: "religion_12", name: "Religion", books: 7, pages: 1 },
  { slug: "nonfiction_13", name: "Nonfiction", books: 110, pages: 6 },
  { slug: "music_14", name: "Music", books: 13, pages: 1 },
  { slug: "science-fiction_16", name: "Science Fiction", books: 16, pages: 1 },
  { slug: "sports-and-games_17", name: "Sports and Games", books: 5, pages: 1 },
  { slug: "fantasy_19", name: "Fantasy", books: 48, pages: 3 },
  { slug: "new-adult_20", name: "New Adult", books: 6, pages: 1 },
  { slug: "young-adult_21", name: "Young Adult", books: 54, pages: 3 },
  { slug: "science_22", name: "Science", books: 14, pages: 1 },
  { slug: "poetry_23", name: "Poetry", books: 19, pages: 1 },
  { slug: "paranormal_24", name: "Paranormal", books: 1, pages: 1 },
  { slug: "art_25", name: "Art", books: 8, pages: 1 },
  { slug: "psychology_26", name: "Psychology", books: 7, pages: 1 },
  { slug: "autobiography_27", name: "Autobiography", books: 9, pages: 1 },
  { slug: "parenting_28", name: "Parenting", books: 1, pages: 1 },
  { slug: "adult-fiction_29", name: "Adult Fiction", books: 1, pages: 1 },
  { slug: "humor_30", name: "Humor", books: 10, pages: 1 },
  { slug: "horror_31", name: "Horror", books: 17, pages: 1 },
  { slug: "history_32", name: "History", books: 18, pages: 1 },
  { slug: "food-and-drink_33", name: "Food and Drink", books: 30, pages: 2 },
  { slug: "christian-fiction_34", name: "Christian Fiction", books: 6, pages: 1 },
  { slug: "business_35", name: "Business", books: 12, pages: 1 },
  { slug: "biography_36", name: "Biography", books: 5, pages: 1 },
  { slug: "thriller_37", name: "Thriller", books: 11, pages: 1 },
  { slug: "contemporary_38", name: "Contemporary", books: 3, pages: 1 },
  { slug: "spirituality_39", name: "Spirituality", books: 6, pages: 1 },
  { slug: "academic_40", name: "Academic", books: 1, pages: 1 },
  { slug: "self-help_41", name: "Self Help", books: 5, pages: 1 },
  { slug: "historical_42", name: "Historical", books: 2, pages: 1 },
  { slug: "christian_43", name: "Christian", books: 3, pages: 1 },
  { slug: "suspense_44", name: "Suspense", books: 1, pages: 1 },
  { slug: "short-stories_45", name: "Short Stories", books: 1, pages: 1 },
  { slug: "novels_46", name: "Novels", books: 1, pages: 1 },
  { slug: "health_47", name: "Health", books: 4, pages: 1 },
  { slug: "politics_48", name: "Politics", books: 3, pages: 1 },
  { slug: "cultural_49", name: "Cultural", books: 1, pages: 1 },
  { slug: "crime_51", name: "Crime", books: 1, pages: 1 },
];

/** How many pages a run of this category can read. */
export function maxPages(category: ScraperCategory): number {
  return Math.min(MAX_PAGES, category.pages);
}

export function findCategory(slug: string): ScraperCategory | undefined {
  return slug === ALL_BOOKS.slug ? ALL_BOOKS : CATEGORIES.find((category) => category.slug === slug);
}
