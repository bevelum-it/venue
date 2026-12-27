import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { toIntlPhone } from "@/lib/phone";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { handleApiError } from "@/lib/api-utils";

export async function POST(req: NextRequest) {
  try {
    await rateLimit("data-request-ip", clientIp(req.headers), 10, 60 * 60);
    const body = await req.json();
    const name = String(body.name || "").trim().slice(0, 100);
    const phone = toIntlPhone(String(body.phone || ""));
    if (!name || !phone) {
      return NextResponse.json({ error: "Your name and a valid mobile number are required." }, { status: 400 });
    }
    // Nothing is deleted here: anyone can type any number, so an admin calls it first.
    await prisma.dataRequest.create({ data: { name, phone, note: String(body.note || "").trim().slice(0, 500) || null } });
    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
