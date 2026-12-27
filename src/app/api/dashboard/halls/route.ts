import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { ALL_VENUE_ROLES, MANAGEMENT_ROLES, requireVenueRole } from "@/lib/auth";
import { parseCharges, RuleError, slotTimesProblem } from "@/lib/booking-rules";
import { readHallNumbers, readSentHallNumbers } from "@/lib/hall-fields";
import { keepUnchanged, parseFacts, readFacts } from "@/lib/hall-facts";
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

    const hallNumbers = readHallNumbers(body);
    if ("error" in hallNumbers) {
      return NextResponse.json({ error: hallNumbers.error }, { status: 400 });
    }

    const facilities = Array.isArray(body.facilities)
      ? body.facilities
      : String(body.facilities || "")
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean);

    const images = Array.isArray(body.images)
      ? body.images
      : body.imageUrl
        ? [String(body.imageUrl).trim()]
        : [];

    const hall = await prisma.hall.create({
      data: {
        venueId: session.venueId,
        name,
        nameBn: body.nameBn ? String(body.nameBn).trim() : null,
        description: body.description ? String(body.description).trim() : null,
        imagesJson: JSON.stringify(images),
        facilitiesJson: JSON.stringify(facilities),
        factsJson: JSON.stringify(readFacts(body.facts)),
        ...hallNumbers.values,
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

    if (body.name !== undefined && !String(body.name ?? "").trim()) {
      return NextResponse.json({ error: "Hall name is required." }, { status: 400 });
    }

    const slotTimes = {
      dayStart: String(body.dayStart ?? existing.dayStart),
      dayEnd: String(body.dayEnd ?? existing.dayEnd),
      nightStart: String(body.nightStart ?? existing.nightStart),
      nightEnd: String(body.nightEnd ?? existing.nightEnd),
      cleaningGapMinutes: Number(body.cleaningGapMinutes ?? existing.cleaningGapMinutes),
    };
    const problem = slotTimesProblem(slotTimes);
    if (problem) throw new RuleError(problem);
    const hallNumbers = readSentHallNumbers(body);
    if ("error" in hallNumbers) {
      return NextResponse.json({ error: hallNumbers.error }, { status: 400 });
    }

    const facts = body.facts === undefined ? null : readFacts(body.facts);
    let factData = {};
    if (facts) {
      const { verifiedByJson } = await prisma.hall.findUniqueOrThrow({ where: { id }, select: { verifiedByJson: true } });
      const before = parseFacts(existing.factsJson);
      factData = {
        factsJson: JSON.stringify(facts),
        verifiedJson: JSON.stringify(keepUnchanged(parseFacts(existing.verifiedJson), before, facts)),
        verifiedByJson: JSON.stringify(keepUnchanged(parseFacts(verifiedByJson), before, facts)),
      };
    }

    const updated = await prisma.hall.update({
      // With facts, an admin check made a moment ago must not be overwritten.
      where: { id: existing.id, updatedAt: facts ? existing.updatedAt : undefined },
      data: {
        ...factData,
        ...slotTimes,
        holdHours:
          body.holdHours !== undefined
            ? Math.max(1, Math.min(720, Math.round(Number(body.holdHours)) || 48))
            : undefined,
        chargesJson: body.chargesJson !== undefined ? JSON.stringify(parseCharges(body.chargesJson)) : undefined,
        plateCostEstimate:
          body.plateCostEstimate !== undefined
            ? Math.max(0, Math.round(Number(body.plateCostEstimate)) || 0) || null
            : undefined,
        name: body.name !== undefined ? String(body.name).trim() : existing.name,
        nameBn: body.nameBn !== undefined ? (body.nameBn ? String(body.nameBn).trim() : null) : existing.nameBn,
        description: body.description !== undefined ? String(body.description).trim() : existing.description,
        ...hallNumbers.values,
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
