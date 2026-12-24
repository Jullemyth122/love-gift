import type { MetadataRoute } from "next";
import { aiCrawlers, SITE_URL } from "../lib/site.ts";

// Every gift lives at /?tx=…, and the site's own query strings are all private or passing (gift IDs, checkout returns,
// passcodes), so no address with a query is crawled. This matters beyond privacy: crawlers run JavaScript, so one that
// followed a gift link would read the note and count as the recipient opening it.
const rule = { allow: "/", disallow: ["/*?", "/api/", "/admin"] };

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", ...rule }, { userAgent: aiCrawlers, ...rule }],
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
