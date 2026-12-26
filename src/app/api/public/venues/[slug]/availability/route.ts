import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getHallMonthAvailability } from "@/lib/booking-engine";
import { handleApiError } from "@/lib/api-utils";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await context.params;
    const { searchParams } = new URL(req.url);
    const hallId = searchParams.get("hallId") || "";
    const month =
      searchParams.get("month") ||
      `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, "0")}`;

    const venue = await prisma.venue.findFirst({
      where: { slug, status: "VERIFIED" },
      select: { id: true, halls: { where: { id: hallId, isActive: true, isPublic: true }, select: { id: true } } },
    });

    if (!venue || venue.halls.length === 0) {
      return NextResponse.json({ error: "Verified hall not found" }, { status: 404 });
    }

    const days = await getHallMonthAvailability(hallId, month);
    return NextResponse.json({ month, hallId, days });
  } catch (err) {
    return handleApiError(err);
  }
}
