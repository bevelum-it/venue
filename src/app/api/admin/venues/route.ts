import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSuperAdmin } from "@/lib/auth";
import { HALL_FACTS, parseFacts } from "@/lib/hall-facts";
import { handleApiError } from "@/lib/api-utils";

export async function GET() {
  try {
    await requireSuperAdmin();

    const [venues, auditLogs, usersCount, bookingsCount] = await Promise.all([
      prisma.venue.findMany({
        omit: { verifiedBy: false, tradeLicenceCheckedBy: false },
        include: {
          halls: {
            select: { id: true, name: true, factsJson: true, verifiedJson: true, verifiedByJson: true },
            orderBy: { createdAt: "asc" },
          },
          _count: {
            select: { halls: true, bookings: true, users: true, customers: true },
          },
          users: {
            select: { id: true, name: true, phone: true, email: true, role: true, isActive: true },
          },
        },
        orderBy: { createdAt: "desc" },
      }),
      prisma.auditLog.findMany({
        include: { venue: { select: { name: true } } },
        orderBy: { createdAt: "desc" },
        take: 40,
      }),
      prisma.user.count(),
      prisma.booking.count({ where: { isBlockedDate: false } }),
    ]);

    const dataRequests = await prisma.dataRequest.findMany({ where: { handledAt: null }, orderBy: { createdAt: "asc" } });

    return NextResponse.json({
      dataRequests,
      stats: {
        totalVenues: venues.length,
        verifiedVenues: venues.filter((v) => v.status === "VERIFIED").length,
        pendingVenues: venues.filter((v) => v.status === "PENDING_KYC").length,
        totalUsers: usersCount,
        totalBookings: bookingsCount,
      },
      venues,
      auditLogs,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

async function checkFact(
  admin: { userId: string; name: string },
  body: { hallId: string; fact: string; value?: string; verified?: boolean }
) {
  const hall = await prisma.hall.findUnique({ where: { id: String(body.hallId) }, omit: { verifiedByJson: false } });
  const fact = HALL_FACTS.find((f) => f.key === body.fact);
  if (!hall || !fact) return NextResponse.json({ error: "Hall or detail not found." }, { status: 404 });

  const value = parseFacts(hall.factsJson)[fact.key];
  const stale = NextResponse.json({ error: "The hall changed this answer. Reload and check again." }, { status: 409 });
  if (body.verified && (!value || value !== body.value)) return stale;

  const dates = parseFacts(hall.verifiedJson);
  const names = parseFacts(hall.verifiedByJson);
  if (body.verified) {
    dates[fact.key] = new Date().toISOString();
    names[fact.key] = admin.name;
  } else {
    delete dates[fact.key];
    delete names[fact.key];
  }
  const saved = await prisma.hall.updateMany({
    where: { id: hall.id, updatedAt: hall.updatedAt },
    data: { verifiedJson: dates, verifiedByJson: names },
  });
  if (!saved.count) return stale;

  await prisma.auditLog.create({
    data: {
      venueId: hall.venueId,
      actorId: admin.userId,
      actorName: admin.name,
      action: body.verified ? "HALL_FACT_VERIFIED" : "HALL_FACT_UNVERIFIED",
      targetType: "Hall",
      targetId: hall.id,
      details: `${hall.name}: ${fact.label} = ${value ?? "(empty)"}`,
    },
  });
  return NextResponse.json({ ok: true });
}

export async function PATCH(req: NextRequest) {
  try {
    const admin = await requireSuperAdmin();
    const body = await req.json();
    if (body.dataRequestId) {
      const { count } = await prisma.dataRequest.updateMany({
        where: { id: String(body.dataRequestId), handledAt: null },
        data: { handledAt: new Date(), handledBy: admin.name },
      });
      if (!count) return NextResponse.json({ error: "Open request not found." }, { status: 404 });
      await prisma.auditLog.create({
        data: { actorId: admin.userId, actorName: admin.name, action: "DATA_REQUEST_HANDLED", targetType: "DataRequest", targetId: String(body.dataRequestId) },
      });
      return NextResponse.json({ ok: true });
    }
    if (body.hallId) return await checkFact(admin, body);
    const venueId = String(body.venueId || "");

    const venue = await prisma.venue.findUnique({ where: { id: venueId } });
    if (!venue) {
      return NextResponse.json({ error: "Venue not found." }, { status: 404 });
    }

    const data: Record<string, unknown> = {};
    if (body.status && ["VERIFIED", "PENDING_KYC", "SUSPENDED", "REJECTED"].includes(body.status)) {
      data.status = body.status;
      if (body.status !== venue.status) {
        data.verifiedAt = body.status === "VERIFIED" ? new Date() : null;
        data.verifiedBy = body.status === "VERIFIED" ? admin.name : null;
      }
    }
    if (body.subscriptionPlan && ["PILOT", "GROWTH", "ENTERPRISE"].includes(body.subscriptionPlan)) {
      data.subscriptionPlan = body.subscriptionPlan;
    }
    if (
      body.subscriptionStatus &&
      ["ACTIVE", "TRIAL", "PAST_DUE", "CANCELLED"].includes(body.subscriptionStatus)
    ) {
      data.subscriptionStatus = body.subscriptionStatus;
    }
    if (body.kycNotes !== undefined) {
      data.kycNotes = String(body.kycNotes);
    }

    if (typeof body.tradeLicenceChecked === "boolean") {
      // The number the admin looked at must still be the one on file.
      if (body.tradeLicenceChecked && (!venue.kycTradeLicense || body.value !== venue.kycTradeLicense)) {
        return NextResponse.json({ error: "The trade licence number changed. Reload and check again." }, { status: 409 });
      }
      data.tradeLicenceCheckedAt = body.tradeLicenceChecked ? new Date() : null;
      data.tradeLicenceCheckedBy = body.tradeLicenceChecked ? admin.name : null;
    }

    const updated = await prisma.venue.update({
      where: { id: venueId },
      data,
    });

    await prisma.auditLog.create({
      data: {
        venueId,
        actorId: admin.userId,
        actorName: admin.name,
        action: `VENUE_${String(data.status || "UPDATED")}`,
        targetType: "Venue",
        targetId: venueId,
        details: `Super Admin updated ${venue.name}: ${JSON.stringify(data)}`,
      },
    });

    return NextResponse.json({ venue: updated });
  } catch (err) {
    return handleApiError(err);
  }
}
