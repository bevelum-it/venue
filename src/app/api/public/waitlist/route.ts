import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { expireStaleHolds } from "@/lib/booking-engine";
import { toIntlPhone } from "@/lib/phone";
import { dbDay, isCalendarDate, todayInDhaka } from "@/lib/pricing";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { getSlotUnitsForTimeSlot } from "@/lib/slots";
import { consentNow } from "@/lib/legal";
import { handleApiError } from "@/lib/api-utils";

export async function POST(req: NextRequest) {
  try {
    await rateLimit("waitlist-ip", clientIp(req.headers), 40, 60 * 60);
    const body = await req.json();
    const hallId = String(body.hallId || "");
    const eventDate = String(body.eventDate || "");
    const timeSlot = String(body.timeSlot || "");
    const name = String(body.customerName || "").trim().slice(0, 100);
    const phone = toIntlPhone(String(body.customerPhone || ""));

    if (!isCalendarDate(eventDate) || eventDate < todayInDhaka() || !["DAY", "NIGHT", "FULL_DAY"].includes(timeSlot)) {
      return NextResponse.json({ error: "Choose a coming date and a time slot." }, { status: 400 });
    }
    if (!name || !phone) {
      return NextResponse.json(
        { error: "Your name and a valid mobile number are required. Check the country code." },
        { status: 400 }
      );
    }
    if (body.acceptTerms !== true) {
      return NextResponse.json({ error: "Please agree to the terms and privacy policy." }, { status: 400 });
    }
    await rateLimit("waitlist-phone", phone, 5, 60 * 60);
    await expireStaleHolds();

    const hall = await prisma.hall.findFirst({
      where: { id: hallId, isActive: true, isPublic: true, venue: { status: "VERIFIED" } },
      include: { slotLocks: { where: { eventDate: dbDay(eventDate), slotUnit: { in: getSlotUnitsForTimeSlot(timeSlot) } } } },
    });
    if (!hall) return NextResponse.json({ error: "Selected hall not found." }, { status: 404 });
    if (hall.slotLocks.length === 0) {
      return NextResponse.json({ error: "This slot is free. You can send a booking request now." }, { status: 409 });
    }

    // Joining again keeps the first place in the queue; after a missed offer it starts at the back.
    const key = { hallId, eventDate: dbDay(eventDate), timeSlot, phone };
    const consent = consentNow();
    const { count } = await prisma.waitlistEntry.updateMany({
      where: { ...key, status: { in: ["EXPIRED", "BOOKED"] } },
      data: { status: "WAITING", offerExpiresAt: null, createdAt: new Date(), ...consent },
    });
    if (count === 0) {
      await prisma.waitlistEntry.upsert({
        where: { hallId_eventDate_timeSlot_phone: key },
        update: consent,
        create: { ...key, venueId: hall.venueId, name, ...consent },
      });
    }
    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
