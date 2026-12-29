import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { ALL_VENUE_ROLES, requireVenueRole } from "@/lib/auth";
import { expireStaleHolds } from "@/lib/booking-engine";
import { computeBookingLedger } from "@/lib/ledger";
import { dateInDhaka, dbDay, todayInDhaka } from "@/lib/pricing";
import { trackingToken } from "@/lib/tracking-token";
import { addDaysTo, instalmentSchedule, parseInstalmentPlan } from "@/lib/booking-rules";
import { buildWhatsAppUrl, getAppUrl } from "@/lib/phone";
import { handleApiError } from "@/lib/api-utils";

export async function GET() {
  try {
    const session = await requireVenueRole(ALL_VENUE_ROLES);
    await expireStaleHolds();

    const venueId = session.venueId;
    const today = todayInDhaka();

    const [venue, halls, bookings, notifications] = await Promise.all([
      prisma.venue.findUnique({ where: { id: venueId } }),
      prisma.hall.findMany({
        where: { venueId, isActive: true },
        include: {
          slotLocks: {
            where: { eventDate: dbDay(today) },
            select: { slotUnit: true },
          },
        },
        orderBy: { name: "asc" },
      }),
      prisma.booking.findMany({
        where: { venueId },
        include: {
          hall: { select: { name: true } },
          customer: { select: { name: true, phone: true } },
          payments: { select: { category: true, amount: true, reversesId: true } },
        },
        orderBy: { createdAt: "desc" },
      }),
      prisma.notificationLog.findMany({
        where: { venueId },
        orderBy: { createdAt: "desc" },
        take: 10,
      }),
    ]);

    const todaysBookings = bookings.filter(
      (b) => b.eventDate === today && !b.isBlockedDate && b.status !== "CANCELLED" && b.status !== "REJECTED"
    );
    const upcomingEvents = bookings.filter(
      (b) =>
        b.eventDate >= today &&
        !b.isBlockedDate &&
        (b.status === "CONFIRMED" || b.status === "ON_HOLD")
    );
    const pendingRequests = bookings.filter((b) => b.status === "PENDING");
    const activeHolds = bookings.filter((b) => b.status === "ON_HOLD");

    let totalReceivable = 0;
    let totalRentCollected = 0;
    let totalDepositsHeld = 0;
    const remindUntil = addDaysTo(today, 3);
    const paymentReminders: {
      id: string;
      referenceCode: string;
      customerName: string;
      dueDate: string;
      amount: number;
      overdue: boolean;
      whatsappUrl: string;
    }[] = [];

    for (const b of bookings) {
      if (b.isBlockedDate || b.status === "CANCELLED" || b.status === "REJECTED") continue;
      const l = computeBookingLedger(b.totalRentPayable, b.securityDepositRequired, b.payments);
      totalRentCollected += l.rentPaid;
      totalDepositsHeld += l.depositHeld;
      if (b.status === "CONFIRMED" || b.status === "ON_HOLD" || b.status === "COMPLETED") {
        totalReceivable += l.rentDue;
      }
      if (b.status === "CONFIRMED" || b.status === "ON_HOLD") {
        const due = instalmentSchedule(
          parseInstalmentPlan(b.instalmentPlanJson),
          b.totalRentPayable,
          b.eventDate,
          dateInDhaka(b.createdAt),
          l.rentPaid
        ).filter((i) => i.remaining > 0 && i.dueDate <= remindUntil);
        if (due.length > 0) {
          const amount = due.reduce((sum, i) => sum + i.remaining, 0);
          const dueDate = due[0].dueDate;
          paymentReminders.push({
            id: b.id,
            referenceCode: b.referenceCode,
            customerName: b.customerName ?? b.customer.name,
            dueDate,
            amount,
            overdue: dueDate < today,
            whatsappUrl: buildWhatsAppUrl(
              b.customer.phone,
              `Assalamu Alaikum ${b.customerName ?? b.customer.name}, BDT ${amount.toLocaleString()} for your booking ${b.referenceCode} at ${session.venueName} is due on ${dueDate} (Bangladesh time). Details: ${getAppUrl()}/track?ref=${b.referenceCode}&token=${trackingToken(b.id)}`
            ),
          });
        }
      }
    }

    return NextResponse.json({
      venue,
      user: session,
      kpis: {
        todaysEvents: todaysBookings.length,
        upcomingEvents: upcomingEvents.length,
        pendingRequests: pendingRequests.length,
        activeHolds: activeHolds.length,
        totalRentCollected,
        totalReceivable,
        totalDepositsHeld,
      },
      hallsToday: halls.map((h) => ({
        id: h.id,
        name: h.name,
        dayLocked: h.slotLocks.some((s) => s.slotUnit === "DAY"),
        nightLocked: h.slotLocks.some((s) => s.slotUnit === "NIGHT"),
      })),
      paymentReminders: paymentReminders.sort((a, b) => a.dueDate.localeCompare(b.dueDate)),
      recentBookings: bookings.slice(0, 8),
      notifications,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
