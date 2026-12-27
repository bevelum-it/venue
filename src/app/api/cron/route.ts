import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { expireStaleHolds } from "@/lib/booking-engine";
import { handleApiError } from "@/lib/api-utils";

const sha256 = (value: string) => crypto.createHash("sha256").update(value).digest();

/** Called every minute by a scheduler (see DEPLOYMENT.md). Every task must be safe to run twice. */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const sent = req.headers.get("authorization") || "";
  if (!secret || !crypto.timingSafeEqual(sha256(sent), sha256(`Bearer ${secret}`))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    return NextResponse.json({ expiredHolds: await expireStaleHolds() });
  } catch (err) {
    return handleApiError(err);
  }
}
