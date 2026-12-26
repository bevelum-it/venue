import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getAppUrl } from "@/lib/phone";
import { VenueMicrositeClient } from "@/components/VenueMicrositeClient";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const venue = await prisma.venue.findFirst({
    where: { slug, status: "VERIFIED" },
    select: {
      name: true,
      nameBn: true,
      area: true,
      city: true,
      description: true,
      coverImageUrl: true,
    },
  });

  if (!venue) {
    return { title: "Venue Not Found" };
  }

  return {
    title: `${venue.name}${venue.nameBn ? ` (${venue.nameBn})` : ""} — ${venue.area}, ${venue.city}`,
    description: `${venue.description} Check real-time available dates, hall photos, capacities, and request booking directly on VenueFlow.`,
    openGraph: {
      title: `${venue.name} | VenueFlow`,
      description: venue.description,
      images: venue.coverImageUrl ? [{ url: venue.coverImageUrl }] : [],
      type: "website",
    },
  };
}

export default async function VenueMicrositePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const venue = await prisma.venue.findFirst({
    where: { slug, status: "VERIFIED" },
    include: {
      halls: {
        where: { isActive: true, isPublic: true },
        orderBy: { capacityDining: "desc" },
      },
      packages: {
        where: { isPublic: true },
        orderBy: { price: "asc" },
      },
    },
  });

  if (!venue) {
    notFound();
  }

  const baseUrl = getAppUrl();
  const maxCapacity = Math.max(
    0,
    ...venue.halls.map((h) => Math.max(h.capacityDining, h.capacityWaiting))
  );

  // Schema.org EventVenue structured data for Google Search indexing
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "EventVenue",
    name: venue.name,
    alternateName: venue.nameBn || undefined,
    description: venue.description,
    url: `${baseUrl}/v/${venue.slug}`,
    telephone: `+88${venue.phone}`,
    image: venue.coverImageUrl || undefined,
    maximumAttendeeCapacity: maxCapacity || undefined,
    address: {
      "@type": "PostalAddress",
      streetAddress: venue.address,
      addressLocality: venue.city,
      addressRegion: venue.city,
      addressCountry: "BD",
    },
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <VenueMicrositeClient venue={venue} />
    </>
  );
}
