import type { MetadataRoute } from "next";
import { getAppUrl } from "@/lib/phone";

export default function robots(): MetadataRoute.Robots {
  const baseUrl = getAppUrl();
  return {
    rules: {
      userAgent: "*",
      allow: ["/", "/v/", "/track", "/register"],
      disallow: ["/dashboard", "/admin", "/api/dashboard", "/api/admin"],
    },
    sitemap: `${baseUrl}/sitemap.xml`,
  };
}
