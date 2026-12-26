import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { isValidBdPhone, normalizeBdPhone, slugify } from "@/lib/phone";
import { hashPassword, setSessionCookie } from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const ownerName = String(body.ownerName || "").trim();
    const phone = normalizeBdPhone(String(body.phone || ""));
    const email = body.email ? String(body.email).trim().toLowerCase() : null;
    const password = String(body.password || "");

    const venueName = String(body.venueName || "").trim();
    const venueNameBn = body.venueNameBn ? String(body.venueNameBn).trim() : null;
    const city = String(body.city || "Sylhet").trim();
    const area = String(body.area || "").trim();
    const address = String(body.address || "").trim();
    const description = String(
      body.description ||
        `${venueName} — convention hall and event venue in ${area || city}, Bangladesh.`
    ).trim();
    const kycTradeLicense = body.kycTradeLicense ? String(body.kycTradeLicense).trim() : null;
    const kycTinNumber = body.kycTinNumber ? String(body.kycTinNumber).trim() : null;

    if (!ownerName || !venueName || !area || !address) {
      return NextResponse.json(
        { error: "Owner name, venue name, area, and address are required." },
        { status: 400 }
      );
    }
    if (!isValidBdPhone(phone)) {
      return NextResponse.json(
        { error: "Enter a valid 11-digit Bangladeshi mobile number (e.g. 017XXXXXXXX)." },
        { status: 400 }
      );
    }
    if (password.length < 6) {
      return NextResponse.json(
        { error: "Password must be at least 6 characters." },
        { status: 400 }
      );
    }

    const existingUser = await prisma.user.findFirst({
      where: email ? { OR: [{ phone }, { email }] } : { phone },
    });
    if (existingUser) {
      return NextResponse.json(
        { error: "An account with this mobile number or email already exists." },
        { status: 409 }
      );
    }

    let slug = slugify(`${venueName}-${city}`);
    if (!slug) slug = `venue-${Date.now()}`;
    const existingSlug = await prisma.venue.findUnique({ where: { slug } });
    if (existingSlug) {
      slug = `${slug}-${Math.floor(100 + Math.random() * 899)}`;
    }

    const passwordHash = await hashPassword(password);

    const created = await prisma.$transaction(async (tx) => {
      const venue = await tx.venue.create({
        data: {
          name: venueName,
          nameBn: venueNameBn,
          slug,
          status: "PENDING_KYC",
          city,
          area,
          address,
          phone,
          whatsapp: phone,
          email,
          description,
          coverImageUrl:
            "https://images.unsplash.com/photo-1519167758481-83f550bb49b3?auto=format&fit=crop&w=1600&q=80",
          kycTradeLicense,
          kycTinNumber,
          kycNotes: "Registered via self-serve onboarding portal.",
        },
      });

      const user = await tx.user.create({
        data: {
          name: ownerName,
          email,
          phone,
          passwordHash,
          role: "VENUE_OWNER",
          venueId: venue.id,
        },
      });

      await tx.hall.create({
        data: {
          venueId: venue.id,
          name: "Main Convention Hall",
          nameBn: "প্রধান কনভেনশন হল",
          capacityDining: Number(body.capacityDining) || 400,
          capacityWaiting: Number(body.capacityWaiting) || 600,
          capacitySeminar: Number(body.capacitySeminar) || 500,
          facilitiesJson: JSON.stringify(["AC", "Generator Backup", "Parking", "Stage"]),
          basePriceDay: Number(body.basePriceDay) || 70000,
          basePriceNight: Number(body.basePriceNight) || 90000,
          basePriceFullDay: Number(body.basePriceFullDay) || 140000,
        },
      });

      await tx.auditLog.create({
        data: {
          venueId: venue.id,
          actorId: user.id,
          actorName: ownerName,
          action: "VENUE_REGISTERED",
          targetType: "Venue",
          targetId: venue.id,
          details: `Registered new venue "${venueName}" (pending KYC review).`,
        },
      });

      return { venue, user };
    });

    await setSessionCookie({
      userId: created.user.id,
      name: created.user.name,
      email: created.user.email,
      phone: created.user.phone,
      role: "VENUE_OWNER",
      venueId: created.venue.id,
      venueSlug: created.venue.slug,
      venueName: created.venue.name,
    });

    return NextResponse.json(
      {
        venue: { id: created.venue.id, slug: created.venue.slug, status: created.venue.status },
        redirectTo: "/dashboard",
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
