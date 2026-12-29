import { Prisma } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { ALL_VENUE_ROLES, MANAGEMENT_ROLES, requireVenueRole } from "@/lib/auth";
import { asList, isValidBdPhone, normalizeBdPhone } from "@/lib/phone";
import { MAX_INT, wholeNumber } from "@/lib/hall-fields";
import { parseInstalmentPlan, parsePolicy } from "@/lib/booking-rules";
import { handleApiError } from "@/lib/api-utils";

export async function GET() {
  try {
    const session = await requireVenueRole(ALL_VENUE_ROLES);
    const venue = await prisma.venue.findUnique({ where: { id: session.venueId } });
    return NextResponse.json({ venue });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const session = await requireVenueRole(MANAGEMENT_ROLES);
    const body = await req.json();

    const data: Record<string, unknown> = {};
    if (body.name !== undefined) data.name = String(body.name).trim();
    if (body.nameBn !== undefined) data.nameBn = body.nameBn ? String(body.nameBn).trim() : null;
    if (body.area !== undefined) data.area = String(body.area).trim();
    if (body.city !== undefined) data.city = String(body.city).trim();
    if (body.address !== undefined) data.address = String(body.address).trim();
    if (body.phone !== undefined) data.phone = normalizeBdPhone(String(body.phone));
    if (body.whatsapp !== undefined) data.whatsapp = normalizeBdPhone(String(body.whatsapp));
    if (body.email !== undefined) data.email = body.email ? String(body.email).trim() : null;
    if (body.description !== undefined) data.description = String(body.description).trim();
    if (body.descriptionBn !== undefined)
      data.descriptionBn = body.descriptionBn ? String(body.descriptionBn).trim() : null;
    if (body.announcement !== undefined) {
      data.announcement = String(body.announcement ?? "").trim() || null;
      if (String(data.announcement ?? "").length > 500) {
        return NextResponse.json({ error: "Announcement must be 500 characters or less." }, { status: 400 });
      }
    }
    if (body.coverImageUrl !== undefined) data.coverImageUrl = String(body.coverImageUrl ?? "").trim() || null;
    if (body.galleryJson !== undefined) data.galleryJson = asList(body.galleryJson).map(String);
    if (body.operatingHours !== undefined) data.operatingHours = String(body.operatingHours).trim();
    if (
      body.priceVisibility &&
      ["EXACT", "STARTING_FROM", "QUOTE_ON_REQUEST"].includes(body.priceVisibility)
    ) {
      data.priceVisibility = body.priceVisibility;
    }
    if (body.vatPercent !== undefined) data.vatPercent = Math.max(0, Math.min(30, Number(body.vatPercent) || 0));
    if (body.defaultSecurityDeposit !== undefined) {
      data.defaultSecurityDeposit = wholeNumber(body.defaultSecurityDeposit, "Security deposit", 0, MAX_INT, 0);
    }
    if (body.pricesIncludeVat !== undefined) data.pricesIncludeVat = body.pricesIncludeVat === true;
    if (body.quoteValidDays !== undefined) {
      data.quoteValidDays = Math.max(1, Math.min(60, Math.round(Number(body.quoteValidDays)) || 7));
    }
    if (body.refundPolicyJson !== undefined) {
      const policy = parsePolicy(body.refundPolicyJson);
      data.refundPolicyJson = policy ?? Prisma.DbNull;
    }
    if (body.instalmentPlanJson !== undefined) {
      data.instalmentPlanJson = parseInstalmentPlan(body.instalmentPlanJson);
    }
    if (body.specialDatesJson && typeof body.specialDatesJson === "object" && !Array.isArray(body.specialDatesJson)) {
      data.specialDatesJson = body.specialDatesJson;
    }
    // The form sends back empty fields as null; they must not be saved as the word "null".
    if (body.kycTradeLicense !== undefined) data.kycTradeLicense = String(body.kycTradeLicense ?? "").trim() || null;
    if (body.kycTinNumber !== undefined) data.kycTinNumber = String(body.kycTinNumber ?? "").trim() || null;

    const current = await prisma.venue.findUniqueOrThrow({ where: { id: session.venueId } });
    for (const key of ["name", "area", "city", "address", "phone"] as const) {
      if (data[key] === "") {
        return NextResponse.json({ error: `Venue ${key} is required.` }, { status: 400 });
      }
    }
    // Only a changed number is checked, so an old one does not block other settings.
    for (const key of ["phone", "whatsapp"] as const) {
      const typed = String(body[key] ?? "").trim();
      if (typed && typed !== current[key] && !isValidBdPhone(typed)) {
        return NextResponse.json({ error: `Enter a valid Bangladeshi mobile number for ${key}.` }, { status: 400 });
      }
    }

    if (data.kycTradeLicense !== undefined) {
      if (current.kycTradeLicense !== data.kycTradeLicense) {
        data.tradeLicenceCheckedAt = null;
        data.tradeLicenceCheckedBy = null;
      }
    }

    const updated = await prisma.venue.update({
      where: { id: session.venueId },
      data,
    });

    await prisma.auditLog.create({
      data: {
        venueId: session.venueId,
        actorId: session.userId,
        actorName: session.name,
        action: "VENUE_UPDATED",
        targetType: "Venue",
        targetId: session.venueId,
        details: `Updated venue settings (${Object.keys(data).join(", ")}).`,
      },
    });

    return NextResponse.json({ venue: updated });
  } catch (err) {
    return handleApiError(err);
  }
}
