import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { ALL_VENUE_ROLES, MANAGEMENT_ROLES, requireVenueRole } from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";

export async function GET() {
  try {
    const session = await requireVenueRole(ALL_VENUE_ROLES);
    const halls = await prisma.hall.findMany({
      where: { venueId: session.venueId },
      orderBy: { createdAt: "asc" },
    });
    return NextResponse.json({ halls });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await requireVenueRole(MANAGEMENT_ROLES);
    const body = await req.json();

    const name = String(body.name || "").trim();
    if (!name) {
      return NextResponse.json({ error: "Hall name is required." }, { status: 400 });
    }

    const facilities = Array.isArray(body.facilities)
      ? body.facilities
      : String(body.facilities || "AC, Generator Backup, Parking, Stage")
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean);

    const images = Array.isArray(body.images)
      ? body.images
      : body.imageUrl
        ? [String(body.imageUrl).trim()]
        : [
            "https://images.unsplash.com/photo-1519167758481-83f550bb49b3?auto=format&fit=crop&w=1200&q=80",
          ];

    const hall = await prisma.hall.create({
      data: {
        venueId: session.venueId,
        name,
        nameBn: body.nameBn ? String(body.nameBn).trim() : null,
        description: body.description ? String(body.description).trim() : null,
        imagesJson: JSON.stringify(images),
        capacityDining: Math.max(20, Number(body.capacityDining) || 300),
        capacityWaiting: Math.max(20, Number(body.capacityWaiting) || 450),
        capacitySeminar: Math.max(20, Number(body.capacitySeminar) || 350),
        sizeSqFt: Math.max(500, Number(body.sizeSqFt) || 4500),
        facilitiesJson: JSON.stringify(facilities),
        basePriceDay: Math.max(0, Number(body.basePriceDay) || 70000),
        basePriceNight: Math.max(0, Number(body.basePriceNight) || 90000),
        basePriceFullDay: Math.max(0, Number(body.basePriceFullDay) || 140000),
        weekendSurchargePercent: Number(body.weekendSurchargePercent) || 15,
        peakSeasonSurchargePercent: Number(body.peakSeasonSurchargePercent) || 20,
        lognoSurchargePercent: Number(body.lognoSurchargePercent) || 25,
        offSeasonDiscountPercent: Number(body.offSeasonDiscountPercent) || 10,
        acIncludedHours: Number(body.acIncludedHours) || 5,
        acExtraHourRate: Number(body.acExtraHourRate) || 2500,
        overtimeHourRate: Number(body.overtimeHourRate) || 5000,
        isPublic: body.isPublic !== false,
      },
    });

    return NextResponse.json({ hall }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const session = await requireVenueRole(MANAGEMENT_ROLES);
    const body = await req.json();
    const id = String(body.id || "");

    const existing = await prisma.hall.findFirst({
      where: { id, venueId: session.venueId },
    });
    if (!existing) {
      return NextResponse.json({ error: "Hall not found in your venue." }, { status: 404 });
    }

    const updated = await prisma.hall.update({
      where: { id: existing.id },
      data: {
        name: body.name !== undefined ? String(body.name).trim() : existing.name,
        nameBn: body.nameBn !== undefined ? (body.nameBn ? String(body.nameBn).trim() : null) : existing.nameBn,
        description: body.description !== undefined ? String(body.description).trim() : existing.description,
        capacityDining: body.capacityDining !== undefined ? Number(body.capacityDining) : existing.capacityDining,
        capacityWaiting: body.capacityWaiting !== undefined ? Number(body.capacityWaiting) : existing.capacityWaiting,
        capacitySeminar: body.capacitySeminar !== undefined ? Number(body.capacitySeminar) : existing.capacitySeminar,
        basePriceDay: body.basePriceDay !== undefined ? Number(body.basePriceDay) : existing.basePriceDay,
        basePriceNight: body.basePriceNight !== undefined ? Number(body.basePriceNight) : existing.basePriceNight,
        basePriceFullDay: body.basePriceFullDay !== undefined ? Number(body.basePriceFullDay) : existing.basePriceFullDay,
        weekendSurchargePercent:
          body.weekendSurchargePercent !== undefined
            ? Number(body.weekendSurchargePercent)
            : existing.weekendSurchargePercent,
        peakSeasonSurchargePercent:
          body.peakSeasonSurchargePercent !== undefined
            ? Number(body.peakSeasonSurchargePercent)
            : existing.peakSeasonSurchargePercent,
        lognoSurchargePercent:
          body.lognoSurchargePercent !== undefined
            ? Number(body.lognoSurchargePercent)
            : existing.lognoSurchargePercent,
        offSeasonDiscountPercent:
          body.offSeasonDiscountPercent !== undefined
            ? Number(body.offSeasonDiscountPercent)
            : existing.offSeasonDiscountPercent,
        facilitiesJson:
          body.facilities !== undefined
            ? JSON.stringify(
                Array.isArray(body.facilities)
                  ? body.facilities
                  : String(body.facilities)
                      .split(",")
                      .map((s) => s.trim())
                      .filter(Boolean)
              )
            : existing.facilitiesJson,
        imagesJson:
          body.images !== undefined
            ? JSON.stringify(
                Array.isArray(body.images)
                  ? body.images.map((u: unknown) => String(u).trim()).filter(Boolean)
                  : []
              )
            : body.imagesJson !== undefined
              ? String(body.imagesJson)
              : existing.imagesJson,
        isPublic: body.isPublic !== undefined ? Boolean(body.isPublic) : existing.isPublic,
        isActive: body.isActive !== undefined ? Boolean(body.isActive) : existing.isActive,
      },
    });

    return NextResponse.json({ hall: updated });
  } catch (err) {
    return handleApiError(err);
  }
}
