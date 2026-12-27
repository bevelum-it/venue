import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { MANAGEMENT_ROLES, MIN_PASSWORD_LENGTH, requireVenueRole, hashPassword } from "@/lib/auth";
import { isValidBdPhone, normalizeBdPhone } from "@/lib/phone";
import { handleApiError } from "@/lib/api-utils";

export async function GET() {
  try {
    const session = await requireVenueRole(MANAGEMENT_ROLES);
    const [staff, notifications] = await Promise.all([
      prisma.user.findMany({
        where: { venueId: session.venueId },
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          role: true,
          twoFactorEnabled: true,
          isActive: true,
          createdAt: true,
        },
        orderBy: { createdAt: "asc" },
      }),
      prisma.notificationLog.findMany({
        where: { venueId: session.venueId },
        orderBy: { createdAt: "desc" },
        take: 25,
      }),
    ]);

    return NextResponse.json({ staff, notifications });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await requireVenueRole(["VENUE_OWNER"]);
    const body = await req.json();

    const name = String(body.name || "").trim();
    const phone = normalizeBdPhone(String(body.phone || ""));
    const email = body.email ? String(body.email).trim().toLowerCase() : null;
    const role = String(body.role || "RECEPTIONIST");
    const password = String(body.password || "");

    if (!name || !isValidBdPhone(phone) || password.length < MIN_PASSWORD_LENGTH) {
      return NextResponse.json(
        { error: `Name, valid BD mobile number, and ${MIN_PASSWORD_LENGTH}+ char password are required.` },
        { status: 400 }
      );
    }
    if (!["VENUE_MANAGER", "RECEPTIONIST", "FINANCE_STAFF"].includes(role)) {
      return NextResponse.json({ error: "Invalid staff role." }, { status: 400 });
    }

    const exists = await prisma.user.findFirst({
      where: email ? { OR: [{ phone }, { email }] } : { phone },
    });
    if (exists) {
      return NextResponse.json(
        { error: "A user with this phone or email already exists." },
        { status: 409 }
      );
    }

    const user = await prisma.user.create({
      data: {
        name,
        phone,
        email,
        role,
        passwordHash: await hashPassword(password),
        venueId: session.venueId,
      },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        role: true,
        twoFactorEnabled: true,
        isActive: true,
      },
    });

    return NextResponse.json({ user }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const session = await requireVenueRole(["VENUE_OWNER"]);
    const body = await req.json();
    const userId = String(body.id || "");

    const target = await prisma.user.findFirst({
      where: { id: userId, venueId: session.venueId },
    });
    if (!target) {
      return NextResponse.json({ error: "Staff member not found." }, { status: 404 });
    }

    if (target.role === "VENUE_OWNER") {
      return NextResponse.json(
        { error: "The owner account is managed from Account security." },
        { status: 400 }
      );
    }

    const isActive = body.isActive !== undefined ? Boolean(body.isActive) : target.isActive;
    const updated = await prisma.user.update({
      where: { id: target.id },
      data: {
        isActive,
        sessionVersion: { increment: 1 },
        ...(body.resetTwoFactor
          ? { twoFactorEnabled: false, twoFactorSecret: null, twoFactorLastStep: null }
          : {}),
      },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        role: true,
        twoFactorEnabled: true,
        isActive: true,
      },
    });

    await prisma.auditLog.create({
      data: {
        venueId: session.venueId,
        actorId: session.userId,
        actorName: session.name,
        action: "STAFF_UPDATED",
        targetType: "User",
        targetId: target.id,
        details: `${target.name}: ${isActive ? "active" : "deactivated"}${body.resetTwoFactor ? ", 2FA reset" : ""}`,
      },
    });

    return NextResponse.json({ user: updated });
  } catch (err) {
    return handleApiError(err);
  }
}
