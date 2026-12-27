import { parseFacts, visibleTags } from "@/lib/hall-facts";
import { prisma } from "@/lib/prisma";
import { safeJsonParse } from "@/lib/phone";
import { DiscoveryClient, PublicVenueSummary } from "@/components/DiscoveryClient";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const venues = await prisma.venue.findMany({
    where: { status: "VERIFIED" },
    include: {
      halls: { where: { isActive: true, isPublic: true } },
    },
    orderBy: { name: "asc" },
  });

  const initialVenues: PublicVenueSummary[] = venues.map((v) => {
    const minPrice =
      v.halls.length > 0
        ? Math.min(...v.halls.map((h) => Math.min(h.basePriceDay, h.basePriceNight)))
        : 0;
    const maxDining =
      v.halls.length > 0 ? Math.max(...v.halls.map((h) => h.capacityDining)) : 0;
    const maxWaiting =
      v.halls.length > 0 ? Math.max(...v.halls.map((h) => h.capacityWaiting)) : 0;
    const allFacilities = Array.from(
      new Set(v.halls.flatMap((h) => visibleTags(safeJsonParse<string[]>(h.facilitiesJson, []), parseFacts(h.factsJson))))
    ).slice(0, 6);

    return {
      id: v.id,
      name: v.name,
      nameBn: v.nameBn,
      slug: v.slug,
      verifiedAt: v.verifiedAt?.toISOString() ?? null,
      city: v.city,
      area: v.area,
      address: v.address,
      coverImageUrl: v.coverImageUrl,
      phone: v.phone,
      whatsapp: v.whatsapp,
      priceVisibility: v.priceVisibility,
      hallCount: v.halls.length,
      maxDining,
      maxWaiting,
      startingPrice: v.priceVisibility === "QUOTE_ON_REQUEST" ? null : minPrice,
      facilities: allFacilities,
      dateStatus: null,
    };
  });

  return <DiscoveryClient initialVenues={initialVenues} />;
}
