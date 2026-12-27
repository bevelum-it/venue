import { NextRequest, NextResponse } from "next/server";
import { hashPassword, MIN_PASSWORD_LENGTH, requirePassword, startNewSession } from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const user = await requirePassword(String(body.password || ""));
    const newPassword = String(body.newPassword || "");
    if (newPassword.length < MIN_PASSWORD_LENGTH) {
      return NextResponse.json(
        { error: `New password must be at least ${MIN_PASSWORD_LENGTH} characters.` },
        { status: 400 }
      );
    }
    await startNewSession(user.id, { passwordHash: await hashPassword(newPassword) });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
