import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSuperAdmin } from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";

export async function GET() {
  try {
    await requireSuperAdmin();

    const [venues, auditLogs, usersCount, bookingsCount] = await Promise.all([
      prisma.venue.findMany({
        include: {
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

    return NextResponse.json({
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

export async function PATCH(req: NextRequest) {
  try {
    const admin = await requireSuperAdmin();
    const body = await req.json();
    const venueId = String(body.venueId || "");

    const venue = await prisma.venue.findUnique({ where: { id: venueId } });
    if (!venue) {
      return NextResponse.json({ error: "Venue not found." }, { status: 404 });
    }

    const data: Record<string, unknown> = {};
    if (body.status && ["VERIFIED", "PENDING_KYC", "SUSPENDED", "REJECTED"].includes(body.status)) {
      data.status = body.status;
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
