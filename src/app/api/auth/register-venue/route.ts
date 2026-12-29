import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { isValidBdPhone, normalizeBdPhone, slugify } from "@/lib/phone";
import { hashPassword, MIN_PASSWORD_LENGTH, setSessionCookie } from "@/lib/auth";
import { readHallNumbers } from "@/lib/hall-fields";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { POLICY_VERSION } from "@/lib/legal";
import { handleApiError } from "@/lib/api-utils";

export async function POST(req: NextRequest) {
  try {
    await rateLimit("register-ip", clientIp(req.headers), 10, 60 * 60);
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
    if (password.length < MIN_PASSWORD_LENGTH) {
      return NextResponse.json(
        { error: `Password must be at least ${MIN_PASSWORD_LENGTH} characters.` },
        { status: 400 }
      );
    }

    if (body.acceptTerms !== true) {
      return NextResponse.json({ error: "Please agree to the terms and privacy policy." }, { status: 400 });
    }

    const hallNumbers = readHallNumbers(body);
    if ("error" in hallNumbers) {
      return NextResponse.json({ error: hallNumbers.error }, { status: 400 });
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
          defaultSecurityDeposit: 0, // the owner sets it in venue settings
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
          ...hallNumbers.values,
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
          details: `Registered new venue "${venueName}" (pending KYC review). Agreed to terms and privacy policy ${POLICY_VERSION}.`,
        },
      });

      return { venue, user };
    });

    await setSessionCookie(created.user);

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
