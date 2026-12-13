import { describe, expect, it } from "vitest";
import robots from "@/app/robots";
import { buildSitemap } from "@/app/sitemap";
import { fixtureProjects } from "../fixtures/projects";

const urls = (entries: { url: string }[]) => entries.map((e) => e.url);

describe("buildSitemap", () => {
  it("lists the home page and only live projects in production", () => {
    expect(urls(buildSitemap("production", fixtureProjects))).toEqual([
      "https://sabeehwasim.vercel.app/",
      "https://sabeehwasim.vercel.app/main-live",
      "https://sabeehwasim.vercel.app/small-live",
    ]);
  });

  it("lists the booking system on the live site", () => {
    expect(urls(buildSitemap("production"))).toContain("https://sabeehwasim.vercel.app/booking");
  });

  it("includes hidden projects on previews", () => {
    expect(urls(buildSitemap("preview", fixtureProjects))).toEqual([
      "https://sabeehwasim.vercel.app/",
      "https://sabeehwasim.vercel.app/main-live",
      "https://sabeehwasim.vercel.app/main-hidden",
      "https://sabeehwasim.vercel.app/small-live",
      "https://sabeehwasim.vercel.app/small-hidden",
    ]);
  });
});

describe("robots", () => {
  it("allows the site, keeps crawlers out of the API and the demos, and points at the sitemap", () => {
    const result = robots();
    expect(result.rules).toEqual({ userAgent: "*", allow: "/", disallow: ["/api/", "/dashboard/demo", "/invoices/demo", "/landing/demo", "/tasks/demo", "/scraper/demo", "/forms/demo", "/booking/demo", "/chrome-extension/sample"] });
    expect(result.sitemap).toBe("https://sabeehwasim.vercel.app/sitemap.xml");
  });
});
