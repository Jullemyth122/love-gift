import type { MetadataRoute } from "next";
import { guidePaths, publicPaths, SITE_URL } from "../lib/site.ts";

export default function sitemap(): MetadataRoute.Sitemap {
  const legal = publicPaths.filter(path => path !== "/");
  return [
    { url: `${SITE_URL}/`, changeFrequency: "weekly", priority: 1 },
    ...guidePaths.map(path => ({ url: `${SITE_URL}${path}`, changeFrequency: "monthly" as const, priority: 0.8 })),
    ...legal.map(path => ({ url: `${SITE_URL}${path}`, changeFrequency: "yearly" as const, priority: 0.3 })),
  ];
}
