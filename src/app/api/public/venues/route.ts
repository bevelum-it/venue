import { parseFacts, visibleTags } from "@/lib/hall-facts";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { asList } from "@/lib/phone";
import { dbDay, isCalendarDate } from "@/lib/pricing";
import { expireStaleHolds } from "@/lib/booking-engine";
import { handleApiError } from "@/lib/api-utils";

export async function GET(req: NextRequest) {
  try {
    await expireStaleHolds();

    const { searchParams } = new URL(req.url);
    const q = (searchParams.get("q") || "").trim().toLowerCase();
    const area = (searchParams.get("area") || "").trim().toLowerCase();
    const minCapacity = Number(searchParams.get("capacity") || "0") || 0;
    const budget = Number(searchParams.get("budget") || "0") || 0;
    const sentDate = (searchParams.get("date") || "").trim();
    const date = isCalendarDate(sentDate) ? sentDate : "";

    // STRICTLY VERIFIED venues only — zero leakage of PENDING_KYC or SUSPENDED venues
    const venues = await prisma.venue.findMany({
      where: {
        status: "VERIFIED",
      },
      include: {
        halls: {
          where: { isActive: true, isPublic: true },
          include: {
            slotLocks: date
              ? {
                  where: { eventDate: dbDay(date) },
                  select: { slotUnit: true },
                }
              : false,
          },
        },
      },
      orderBy: { name: "asc" },
    });

    const filtered = venues
      .filter((v) => {
        if (q) {
          const hay = `${v.name} ${v.nameBn || ""} ${v.area} ${v.city} ${v.address}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        if (area) {
          const loc = `${v.area} ${v.city} ${v.address}`.toLowerCase();
          if (!loc.includes(area)) return false;
        }
        if (minCapacity > 0) {
          const maxCap = Math.max(
            0,
            ...v.halls.map((h) => Math.max(h.capacityDining, h.capacityWaiting))
          );
          if (maxCap < minCapacity) return false;
        }
        if (budget > 0) {
          // A hall that hides its prices is left out, so the filter cannot reveal them.
          if (v.priceVisibility === "QUOTE_ON_REQUEST") return false;
          if (!v.halls.some((h) => Math.min(h.basePriceDay, h.basePriceNight) <= budget)) return false;
        }
        if (date) {
          // Keep venues that have at least 1 hall with at least 1 free slot (DAY or NIGHT)
          const hasOpenHall = v.halls.some((h) => {
            const locks = Array.isArray(h.slotLocks) ? h.slotLocks : [];
            return locks.length < 2;
          });
          if (!hasOpenHall) return false;
        }
        return true;
      })
      .map((v) => {
        const minPrice =
          v.halls.length > 0
            ? Math.min(...v.halls.map((h) => Math.min(h.basePriceDay, h.basePriceNight)))
            : 0;
        const maxDining =
          v.halls.length > 0 ? Math.max(...v.halls.map((h) => h.capacityDining)) : 0;
        const maxWaiting =
          v.halls.length > 0 ? Math.max(...v.halls.map((h) => h.capacityWaiting)) : 0;
        const allFacilities = Array.from(
          new Set(
            v.halls.flatMap((h) => visibleTags(asList<string>(h.facilitiesJson), parseFacts(h.factsJson)))
          )
        ).slice(0, 6);

        let dateStatus: "AVAILABLE" | "PARTIAL" | null = null;
        if (date && v.halls.length > 0) {
          const hasFullOpen = v.halls.some(
            (h) => (Array.isArray(h.slotLocks) ? h.slotLocks.length : 0) === 0
          );
          dateStatus = hasFullOpen ? "AVAILABLE" : "PARTIAL";
        }

        return {
          id: v.id,
          name: v.name,
          nameBn: v.nameBn,
          slug: v.slug,
          verifiedAt: v.verifiedAt,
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
          dateStatus,
        };
      });

    return NextResponse.json({ venues: filtered });
  } catch (err) {
    return handleApiError(err);
  }
}
