import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { ALL_VENUE_ROLES, MANAGEMENT_ROLES, requireVenueRole } from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";

export async function GET() {
  try {
    const session = await requireVenueRole(ALL_VENUE_ROLES);
    const packages = await prisma.eventPackage.findMany({
      where: { venueId: session.venueId },
      include: { hall: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
    });
    return NextResponse.json({ packages });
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
      return NextResponse.json({ error: "Package name is required." }, { status: 400 });
    }

    const price = Math.round(Number(body.price));
    if (!(price > 0)) {
      return NextResponse.json({ error: "Package price is required." }, { status: 400 });
    }

    if (body.hallId) {
      const hall = await prisma.hall.findFirst({
        where: { id: String(body.hallId), venueId: session.venueId },
      });
      if (!hall) {
        return NextResponse.json({ error: "Hall not found in your venue." }, { status: 404 });
      }
    }

    const inclusions = Array.isArray(body.inclusions)
      ? body.inclusions
      : String(body.inclusions || "")
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean);

    const pkg = await prisma.eventPackage.create({
      data: {
        venueId: session.venueId,
        hallId: body.hallId ? String(body.hallId) : null,
        name,
        nameBn: body.nameBn ? String(body.nameBn).trim() : null,
        eventType: String(body.eventType || "WEDDING"),
        slotType: String(body.slotType || "NIGHT"),
        price,
        outsideCateringCharge: Math.max(0, Number(body.outsideCateringCharge) || 0),
        lightingCharge: Math.max(0, Number(body.lightingCharge) || 0),
        decorationCharge: Math.max(0, Number(body.decorationCharge) || 0),
        inclusionsJson: JSON.stringify(inclusions),
        isPublic: body.isPublic !== false,
      },
    });

    return NextResponse.json({ package: pkg }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const session = await requireVenueRole(MANAGEMENT_ROLES);
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id") || "";

    const existing = await prisma.eventPackage.findFirst({
      where: { id, venueId: session.venueId },
    });
    if (!existing) {
      return NextResponse.json({ error: "Package not found." }, { status: 404 });
    }
    await prisma.eventPackage.delete({ where: { id: existing.id } });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
