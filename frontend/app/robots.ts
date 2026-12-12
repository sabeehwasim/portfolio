import type { MetadataRoute } from "next";
import { SITE } from "@/lib/site";

export default function robots(): MetadataRoute.Robots {
  return {
    // Demo pages hold per-visitor copies of sample data: nothing there is worth indexing.
    rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/dashboard/demo", "/invoices/demo", "/landing/demo", "/tasks/demo"] },
    sitemap: `${SITE.url}/sitemap.xml`,
  };
}
