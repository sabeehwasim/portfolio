import type { MetadataRoute } from "next";
import { SITE } from "@/lib/site";

export default function robots(): MetadataRoute.Robots {
  return {
    // Demo pages are one visitor's working copy, of sample data or a tool's run: nothing there is worth indexing.
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/api/",
        "/dashboard/demo",
        "/invoices/demo",
        "/landing/demo",
        "/tasks/demo",
        "/scraper/demo",
        "/forms/demo",
        "/booking/demo",
        "/chrome-extension/sample",
      ],
    },
    sitemap: `${SITE.url}/sitemap.xml`,
  };
}
