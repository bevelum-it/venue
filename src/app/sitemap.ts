import type { MetadataRoute } from "next";
import { prisma } from "@/lib/prisma";
import { getAppUrl } from "@/lib/phone";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = getAppUrl();

  // Strictly index VERIFIED convention halls only
  let venueRoutes: MetadataRoute.Sitemap = [];
  try {
    const venues = await prisma.venue.findMany({
      where: { status: "VERIFIED" },
      select: { slug: true, updatedAt: true },
    });
    venueRoutes = venues.map((v) => ({
      url: `${baseUrl}/v/${v.slug}`,
      lastModified: v.updatedAt,
      changeFrequency: "daily",
      priority: 0.9,
    }));
  } catch {
    venueRoutes = [];
  }

  return [
    {
      url: baseUrl,
      lastModified: new Date(),
      changeFrequency: "daily",
      priority: 1,
    },
    {
      url: `${baseUrl}/track`,
      lastModified: new Date(),
      changeFrequency: "weekly",
      priority: 0.5,
    },
    {
      url: `${baseUrl}/register`,
      lastModified: new Date(),
      changeFrequency: "monthly",
      priority: 0.6,
    },
    ...venueRoutes,
  ];
}
