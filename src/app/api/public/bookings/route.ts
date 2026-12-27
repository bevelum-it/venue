import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { buildWhatsAppUrl, getAppUrl, isAbroad, toIntlPhone } from "@/lib/phone";
import { calculateBookingEstimate, isCalendarDate, TimeSlotType, todayInDhaka } from "@/lib/pricing";
import { createBookingWithLock } from "@/lib/booking-engine";
import { trackingToken } from "@/lib/tracking-token";
import { hallMaxGuests } from "@/lib/booking-rules";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { MAX_INT, wholeNumber } from "@/lib/hall-fields";
import { consentNow } from "@/lib/legal";
import { handleApiError } from "@/lib/api-utils";

export async function POST(req: NextRequest) {
  try {
    // Mobile operators put many customers behind one IP, so the per-IP limit is loose.
    await rateLimit("booking-ip", clientIp(req.headers), 40, 60 * 60);
    const body = await req.json();
    const venueSlug = String(body.venueSlug || "").trim();
    const hallId = String(body.hallId || "").trim();
    const packageId = body.packageId ? String(body.packageId).trim() : null;
    const eventDate = String(body.eventDate || "").trim();
    const timeSlot = (body.timeSlot || "NIGHT") as TimeSlotType;
    const eventType = String(body.eventType || "WEDDING").trim().slice(0, 30);
    const guestCount = wholeNumber(body.guestCount, "Guests", 1, MAX_INT, 300);

    const customerName = String(body.customerName || "").trim().slice(0, 100);
    const customerPhone = toIntlPhone(String(body.customerPhone || ""));
    const customerWhatsapp = body.customerWhatsapp
      ? toIntlPhone(String(body.customerWhatsapp))
      : customerPhone;
    const representativeName = String(body.representativeName || "").trim().slice(0, 100) || null;
    const representativePhone = toIntlPhone(String(body.representativePhone || ""));
    const videoCallRequested = body.videoCallRequested === true;
    const customerEmail = body.customerEmail ? String(body.customerEmail).trim() : null;
    const notes = body.notes ? String(body.notes).trim().slice(0, 1000) : null;

    if (!venueSlug || !hallId || !isCalendarDate(eventDate)) {
      return NextResponse.json(
        { error: "Valid venue, hall, and event date (YYYY-MM-DD) are required." },
        { status: 400 }
      );
    }
    if (eventDate < todayInDhaka()) {
      return NextResponse.json({ error: "The event date has already passed." }, { status: 400 });
    }
    if (!customerName || !customerPhone) {
      return NextResponse.json(
        { error: "Your name and a valid mobile number are required. Check the country code." },
        { status: 400 }
      );
    }
    const representativeGiven = Boolean(representativeName || body.representativePhone);
    if (
      (representativeGiven || isAbroad(customerPhone)) &&
      (!representativeName || !representativePhone || isAbroad(representativePhone))
    ) {
      return NextResponse.json(
        { error: "Give the name and Bangladeshi mobile number of someone who can speak for you in Bangladesh." },
        { status: 400 }
      );
    }
    if (!["DAY", "NIGHT", "FULL_DAY"].includes(timeSlot)) {
      return NextResponse.json({ error: "Invalid time slot." }, { status: 400 });
    }
    await rateLimit("booking-phone", customerPhone, 5, 60 * 60);

    const venue = await prisma.venue.findFirst({
      where: { slug: venueSlug, status: "VERIFIED" },
    });
    if (!venue) {
      return NextResponse.json({ error: "Verified venue not found." }, { status: 404 });
    }

    const hall = await prisma.hall.findFirst({
      where: { id: hallId, venueId: venue.id, isActive: true, isPublic: true },
    });
    if (!hall) {
      return NextResponse.json({ error: "Selected hall not found." }, { status: 404 });
    }

    if (venue.refundPolicyJson && body.acceptPolicy !== true) {
      return NextResponse.json(
        { error: "Please read and accept the cancellation and refund rules." },
        { status: 400 }
      );
    }

    if (body.acceptTerms !== true) {
      return NextResponse.json({ error: "Please agree to the terms and privacy policy." }, { status: 400 });
    }

    const maxGuests = hallMaxGuests(hall);
    if (guestCount > maxGuests) {
      return NextResponse.json(
        { error: `This hall holds up to ${maxGuests} guests.` },
        { status: 400 }
      );
    }

    const pkg = packageId
      ? await prisma.eventPackage.findFirst({
          where: {
            id: packageId,
            venueId: venue.id,
            isPublic: true,
            slotType: timeSlot,
            OR: [{ hallId: null }, { hallId: hall.id }],
          },
        })
      : null;
    if (packageId && !pkg) {
      return NextResponse.json(
        { error: "This package is not available for the selected hall and time slot." },
        { status: 400 }
      );
    }

    const addons = {
      outsideCatering: body.includeOutsideCatering ? pkg?.outsideCateringCharge || 20000 : 0,
      lighting: body.includeLighting ? pkg?.lightingCharge || 15000 : 0,
      decoration: body.includeDecoration ? pkg?.decorationCharge || 25000 : 0,
      extraAcHours: Math.max(0, Math.min(8, Number(body.extraAcHours) || 0)),
      overtimeHours: Math.max(0, Math.min(6, Number(body.overtimeHours) || 0)),
      optionalChargeIds: Array.isArray(body.optionalChargeIds)
        ? body.optionalChargeIds.slice(0, 20).map(String)
        : [],
    };

    const estimate = calculateBookingEstimate({
      hall,
      venue,
      eventDate,
      timeSlot,
      packageItem: pkg,
      addons,
    });

    // Anyone can type any phone number here, so an existing customer's details are never overwritten.
    const customerKey = { venueId_phone: { venueId: venue.id, phone: customerPhone } };
    const known = await prisma.customer.findUnique({ where: customerKey });

    const booking = await createBookingWithLock({
      venueId: venue.id,
      hallId: hall.id,
      customerId: async (tx) =>
        (
          await tx.customer.upsert({
            where: customerKey,
            update: {},
            create: {
              venueId: venue.id,
              name: customerName,
              phone: customerPhone,
              whatsapp: customerWhatsapp,
              email: customerEmail,
            },
          })
        ).id,
      packageId: pkg?.id ?? null,
      eventDate,
      timeSlot,
      eventType,
      guestCount,
      status: "PENDING",
      source: "PUBLIC_WEB",
      rentAmount: estimate.adjustedBaseRent,
      addonsJson: addons,
      discountAmount: estimate.discountAmount,
      vatAmount: estimate.vatAmount,
      totalRentPayable: estimate.totalRentPayable,
      securityDepositRequired: estimate.securityDepositRequired,
      priceBreakdownJson: estimate.breakdown,
      refundPolicyJson: venue.refundPolicyJson ?? undefined,
      policyAcceptedAt: venue.refundPolicyJson ? new Date() : null,
      ...consentNow(),
      instalmentPlanJson: venue.instalmentPlanJson ?? undefined,
      representativeName,
      representativePhone,
      videoCallRequested,
      notes:
        !known || known.name === customerName
          ? notes
          : [`Requested by: ${customerName}`, notes].filter(Boolean).join("\n"),
    });

    const extraDetails = [
      representativePhone && `Representative in Bangladesh: ${representativeName} (${representativePhone})`,
      videoCallRequested && "Wants to see the hall by video call",
    ].filter(Boolean);

    const appUrl = getAppUrl();
    const trackingUrl = `${appUrl}/track?ref=${booking.referenceCode}`;
    const whatsappVenueUrl = buildWhatsAppUrl(
      venue.whatsapp || venue.phone,
      `Assalamu Alaikum! I submitted a booking request on VenueFlow.\nRef: ${booking.referenceCode}\nHall: ${hall.name}\nDate: ${eventDate} (${timeSlot}, Bangladesh time)\nEvent: ${eventType} (${guestCount} guests)\nName: ${customerName}\nPhone: ${customerPhone}\n${extraDetails.map((line) => `${line}\n`).join("")}Track: ${trackingUrl}`
    );

    // Notify venue staff (in-app + logged SMS/Email simulation)
    await prisma.notificationLog.create({
      data: {
        venueId: venue.id,
        bookingId: booking.id,
        channel: "IN_APP",
        recipient: "Venue Staff",
        title: "New public booking request",
        message: `${customerName} (${customerPhone}) requested ${hall.name} on ${eventDate} (${timeSlot}). Ref: ${booking.referenceCode}${extraDetails.map((line) => `. ${line}`).join("")}`,
        whatsappUrl: buildWhatsAppUrl(
          customerPhone,
          `Hello ${customerName}, thank you for your booking request at ${venue.name} (Ref: ${booking.referenceCode}) for ${eventDate} (Bangladesh time). We are reviewing availability and will confirm shortly.`
        ),
      },
    });

    return NextResponse.json(
      {
        referenceCode: booking.referenceCode,
        trackingUrl: `/track?ref=${booking.referenceCode}&token=${trackingToken(booking.id)}`,
        whatsappVenueUrl,
        quoteUrl:
          venue.priceVisibility === "QUOTE_ON_REQUEST"
            ? null
            : `/quote/${booking.referenceCode}?token=${trackingToken(booking.id)}`,
        summary: {
          venueName: venue.name,
          hallName: hall.name,
          eventDate,
          timeSlot,
          eventType,
          guestCount,
          status: booking.status,
          estimate:
            venue.priceVisibility === "QUOTE_ON_REQUEST" ? null : estimate,
          priceVisibility: venue.priceVisibility,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
