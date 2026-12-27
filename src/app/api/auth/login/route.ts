import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { normalizeBdPhone } from "@/lib/phone";
import { consumeTotp, setSessionCookie, verifyPassword } from "@/lib/auth";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { handleApiError } from "@/lib/api-utils";

// Compared when the account does not exist, so response time does not reveal who has an account.
const DUMMY_HASH = "$2b$10$Jl8rp5tWvLGuI7RtbAO5IeMR7I6GuLf7KgmJMXiVf0eNDzYXAxkKq";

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
    const identifier = isEmail ? rawIdentifier.toLowerCase() : normalizeBdPhone(rawIdentifier);
    await rateLimit("login-ip", clientIp(req.headers), 60, 15 * 60);
    await rateLimit("login-account", identifier, 15, 15 * 60);

    const user = await prisma.user.findUnique({
      where: isEmail ? { email: identifier } : { phone: identifier },
    });
    const valid = await verifyPassword(password, user?.passwordHash ?? DUMMY_HASH);
    if (!user || !valid || !user.isActive) {
      return NextResponse.json({ error: "Invalid credentials." }, { status: 401 });
    }

    if (user.twoFactorEnabled) {
      if (!otpCode) {
        return NextResponse.json({ requires2FA: true });
      }
      if (!(await consumeTotp(user, otpCode))) {
        return NextResponse.json({ error: "Invalid authenticator code." }, { status: 401 });
      }
    }

    await setSessionCookie(user);

    return NextResponse.json({
      redirectTo: user.role === "SUPER_ADMIN" ? "/admin" : "/dashboard",
    });
  } catch (err) {
    return handleApiError(err);
  }
}
