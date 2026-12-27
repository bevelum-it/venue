import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { consumeTotp, requirePassword, startNewSession } from "@/lib/auth";
import { generateTotpSecret, totpUri } from "@/lib/totp";
import { handleApiError } from "@/lib/api-utils";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const user = await requirePassword(String(body.password || ""));
    const code = String(body.code || "").trim();

    if (body.action === "setup") {
      if (user.twoFactorEnabled) {
        return NextResponse.json({ error: "Two-factor login is already on." }, { status: 400 });
      }
      const secret = generateTotpSecret();
      await prisma.user.update({
        where: { id: user.id },
        data: { twoFactorSecret: secret, twoFactorLastStep: null },
      });
      return NextResponse.json({ secret, uri: totpUri(secret, user.phone) });
    }

    if (body.action !== "enable" && body.action !== "disable") {
      return NextResponse.json({ error: "Invalid action." }, { status: 400 });
    }
    if (!(await consumeTotp(user, code))) {
      return NextResponse.json({ error: "Invalid authenticator code." }, { status: 400 });
    }
    await startNewSession(
      user.id,
      body.action === "enable"
        ? { twoFactorEnabled: true }
        : { twoFactorEnabled: false, twoFactorSecret: null, twoFactorLastStep: null }
    );
    return NextResponse.json({ twoFactorEnabled: body.action === "enable" });
  } catch (err) {
    return handleApiError(err);
  }
}
