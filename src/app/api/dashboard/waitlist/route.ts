import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { BOOKING_ROLES, requireVenueRole } from "@/lib/auth";
import { expireStaleHolds } from "@/lib/booking-engine";
import { buildWhatsAppUrl } from "@/lib/phone";
import { dbDay, todayInDhaka } from "@/lib/pricing";
import { waitlistOfferText } from "@/lib/waitlist";
import { handleApiError } from "@/lib/api-utils";

export async function GET() {
  try {
    const session = await requireVenueRole(BOOKING_ROLES);
    await expireStaleHolds();
    const entries = await prisma.waitlistEntry.findMany({
      where: {
        venueId: session.venueId,
        eventDate: { gte: dbDay(todayInDhaka()) },
        status: { in: ["WAITING", "OFFERED"] },
      },
      include: { hall: { select: { name: true } }, venue: { select: { name: true, slug: true } } },
      orderBy: [{ eventDate: "asc" }, { createdAt: "asc" }],
    });
    return NextResponse.json({
      waitlist: entries.map(({ venue, ...e }) => ({
        ...e,
        whatsappUrl: e.status === "OFFERED" ? buildWhatsAppUrl(e.phone, waitlistOfferText({ ...e, venue })) : null,
      })),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
