import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { ALL_VENUE_ROLES, requireVenueRole } from "@/lib/auth";
import { computeBookingLedger } from "@/lib/ledger";
import { buildWhatsAppUrl, isValidBdPhone, normalizeBdPhone } from "@/lib/phone";
import { todayInDhaka } from "@/lib/pricing";
import { handleApiError } from "@/lib/api-utils";

export async function GET(req: NextRequest) {
  try {
    const session = await requireVenueRole(ALL_VENUE_ROLES);
    const { searchParams } = new URL(req.url);
    const q = (searchParams.get("q") || "").trim().toLowerCase();

    const customers = await prisma.customer.findMany({
      where: { venueId: session.venueId },
      include: {
        bookings: {
          include: {
            hall: { select: { name: true } },
            payments: { select: { category: true, amount: true, reversesId: true } },
          },
          orderBy: { eventDate: "desc" },
        },
      },
      orderBy: { updatedAt: "desc" },
    });

    const today = todayInDhaka();
    const filtered = customers
      .filter((c) => {
        if (!q) return true;
        return `${c.name} ${c.phone} ${c.email || ""}`.toLowerCase().includes(q);
      })
      .map((c) => {
        let outstandingBalance = 0;
        let upcomingEvents = 0;
        let pastEvents = 0;
        for (const b of c.bookings) {
          if (b.isBlockedDate || b.status === "CANCELLED" || b.status === "REJECTED") continue;
          const l = computeBookingLedger(b.totalRentPayable, b.securityDepositRequired, b.payments);
          if (b.status === "CONFIRMED" || b.status === "ON_HOLD" || b.status === "COMPLETED") {
            outstandingBalance += l.rentDue;
          }
          if (b.eventDate >= today) upcomingEvents++;
          else pastEvents++;
        }
        return {
          ...c,
          outstandingBalance,
          upcomingEvents,
          pastEvents,
          whatsappUrl: buildWhatsAppUrl(
            c.whatsapp || c.phone,
            `Assalamu Alaikum ${c.name}, reaching out from ${session.venueName}.`
          ),
        };
      });

    return NextResponse.json({ customers: filtered });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await requireVenueRole(ALL_VENUE_ROLES);
    const body = await req.json();
    const name = String(body.name || "").trim();
    const phone = normalizeBdPhone(String(body.phone || ""));

    if (!name || !isValidBdPhone(phone)) {
      return NextResponse.json(
        { error: "Name and valid 11-digit BD mobile number are required." },
        { status: 400 }
      );
    }

    const customer = await prisma.customer.upsert({
      where: { venueId_phone: { venueId: session.venueId, phone } },
      update: {
        name,
        email: body.email ? String(body.email).trim() : undefined,
        whatsapp: body.whatsapp ? normalizeBdPhone(String(body.whatsapp)) : undefined,
        address: body.address ? String(body.address).trim() : undefined,
        internalNotes: body.internalNotes ? String(body.internalNotes).trim() : undefined,
      },
      create: {
        venueId: session.venueId,
        name,
        phone,
        whatsapp: body.whatsapp ? normalizeBdPhone(String(body.whatsapp)) : phone,
        email: body.email ? String(body.email).trim() : null,
        address: body.address ? String(body.address).trim() : null,
        internalNotes: body.internalNotes ? String(body.internalNotes).trim() : null,
      },
    });

    return NextResponse.json({ customer }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const session = await requireVenueRole(ALL_VENUE_ROLES);
    const body = await req.json();
    const id = String(body.id || "");
    const existing = await prisma.customer.findFirst({
      where: { id, venueId: session.venueId },
    });
    if (!existing) {
      return NextResponse.json({ error: "Customer not found." }, { status: 404 });
    }
    const updated = await prisma.customer.update({
      where: { id: existing.id },
      data: {
        internalNotes: body.internalNotes !== undefined ? String(body.internalNotes) : existing.internalNotes,
        address: body.address !== undefined ? String(body.address) : existing.address,
      },
    });
    return NextResponse.json({ customer: updated });
  } catch (err) {
    return handleApiError(err);
  }
}
