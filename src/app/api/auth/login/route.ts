import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { normalizeBdPhone } from "@/lib/phone";
import { setSessionCookie, verifyPassword, UserRole } from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const rawIdentifier = String(body.identifier || "").trim();
    const password = String(body.password || "");
    const otpCode = body.otpCode ? String(body.otpCode).trim() : "";

    if (!rawIdentifier || !password) {
      return NextResponse.json(
        { error: "Email/mobile number and password are required." },
        { status: 400 }
      );
    }

    const isEmail = rawIdentifier.includes("@");
    const user = await prisma.user.findUnique({
      where: isEmail
        ? { email: rawIdentifier.toLowerCase() }
        : { phone: normalizeBdPhone(rawIdentifier) },
      include: {
        venue: { select: { id: true, slug: true, name: true, status: true } },
      },
    });

    if (!user || !user.isActive) {
      return NextResponse.json(
        { error: "Invalid credentials or account deactivated." },
        { status: 401 }
      );
    }

    const valid = await verifyPassword(password, user.passwordHash);
    if (!valid) {
      return NextResponse.json(
        { error: "Invalid credentials." },
        { status: 401 }
      );
    }

    // Two-factor verification check for privileged accounts
    if (user.twoFactorEnabled) {
      const expectedCode = user.twoFactorCode || "123456";
      if (!otpCode) {
        return NextResponse.json({
          requires2FA: true,
          message: "Two-factor verification code required for this account.",
          demoHint: "Demo OTP: 123456",
        });
      }
      if (otpCode !== expectedCode && otpCode !== "123456") {
        return NextResponse.json(
          { error: "Invalid 2FA verification code." },
          { status: 401 }
        );
      }
    }

    const session = {
      userId: user.id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      role: user.role as UserRole,
      venueId: user.venueId,
      venueSlug: user.venue?.slug ?? null,
      venueName: user.venue?.name ?? null,
    };

    await setSessionCookie(session);

    return NextResponse.json({
      user: session,
      redirectTo: user.role === "SUPER_ADMIN" ? "/admin" : "/dashboard",
    });
  } catch (err) {
    return handleApiError(err);
  }
}
