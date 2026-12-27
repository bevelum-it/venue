import { prisma } from "../src/lib/prisma";
import { createBookingWithLock, expireStaleHolds } from "../src/lib/booking-engine";
import { dbDay } from "../src/lib/pricing";
import { computeBookingLedger } from "../src/lib/ledger";

async function assert(condition: boolean, message: string) {
  if (!condition) {
    throw new Error(`ASSERTION FAILED: ${message}`);
  }
  console.log(`  PASS: ${message}`);
}

async function run() {
  console.log("=== VenueFlow MVP Acceptance Verification ===\n");

  const aman = await prisma.venue.findUnique({
    where: { slug: "demo-surma-convention-center" },
    include: { halls: true, customers: true },
  });
  const kushiara = await prisma.venue.findUnique({
    where: { slug: "demo-barak-convention-hall" },
    include: { customers: true },
  });

  if (!aman || !kushiara || aman.halls.length === 0) {
    throw new Error("Seeded venues not found. Run npm run db:seed first.");
  }

  const hall = aman.halls[0];
  const customer = aman.customers[0];
  const testDate1 = "2027-06-15";
  const testDate2 = "2027-06-16";
  const testDate3 = "2027-06-17";
  const createdBookingIds: string[] = [];

  try {
    // TEST 1: 50-Concurrent-Booking Stress Test
    console.log("Test 1: 50-Concurrent-Booking Stress Test (DAY + overlapping FULL_DAY)");
    const attempts = Array.from({ length: 50 }, (_, idx) => {
      const slot = idx % 2 === 0 ? "DAY" : "FULL_DAY";
      return createBookingWithLock({
        venueId: aman.id,
        hallId: hall.id,
        customerId: customer.id,
        eventDate: testDate1,
        timeSlot: slot,
        eventType: "WEDDING",
        guestCount: 500,
        status: "CONFIRMED",
        source: "WALK_IN",
        rentAmount: 100000,
        totalRentPayable: 100000,
        notes: `Stress test attempt #${idx + 1}`,
      });
    });

    const results = await Promise.allSettled(attempts);
    const succeeded = results.filter((r) => r.status === "fulfilled");
    const failed = results.filter((r) => r.status === "rejected");

    for (const s of succeeded) {
      if (s.status === "fulfilled") createdBookingIds.push(s.value.id);
    }

    await assert(
      succeeded.length === 1,
      `Exactly 1 of 50 concurrent bookings succeeded (got ${succeeded.length})`
    );
    await assert(
      failed.length === 49,
      `Exactly 49 of 50 concurrent bookings rejected with conflict (got ${failed.length})`
    );

    const activeCount = await prisma.booking.count({
      where: {
        hallId: hall.id,
        eventDate: dbDay(testDate1),
        status: { in: ["CONFIRMED", "ON_HOLD"] },
      },
    });
    await assert(activeCount === 1, `DB contains exactly 1 active booking for ${testDate1}`);

    // TEST 2: Partial Day / Night coexistence
    console.log("\nTest 2: Partial DAY + NIGHT Coexistence & FULL_DAY Rejection");
    const dayBk = await createBookingWithLock({
      venueId: aman.id,
      hallId: hall.id,
      customerId: customer.id,
      eventDate: testDate2,
      timeSlot: "DAY",
      eventType: "SEMINAR",
      guestCount: 300,
      status: "CONFIRMED",
      source: "WALK_IN",
      rentAmount: 80000,
      totalRentPayable: 80000,
    });
    createdBookingIds.push(dayBk.id);

    let fullDayRejected = false;
    try {
      const bad = await createBookingWithLock({
        venueId: aman.id,
        hallId: hall.id,
        customerId: customer.id,
        eventDate: testDate2,
        timeSlot: "FULL_DAY",
        eventType: "WEDDING",
        guestCount: 600,
        status: "CONFIRMED",
        source: "WALK_IN",
        rentAmount: 180000,
        totalRentPayable: 180000,
      });
      createdBookingIds.push(bad.id);
    } catch {
      fullDayRejected = true;
    }
    await assert(fullDayRejected, "FULL_DAY booking rejected when DAY slot is already confirmed");

    const nightBk = await createBookingWithLock({
      venueId: aman.id,
      hallId: hall.id,
      customerId: customer.id,
      eventDate: testDate2,
      timeSlot: "NIGHT",
      eventType: "RECEPTION",
      guestCount: 650,
      status: "CONFIRMED",
      source: "WALK_IN",
      rentAmount: 120000,
      totalRentPayable: 120000,
    });
    createdBookingIds.push(nightBk.id);
    await assert(Boolean(nightBk.id), "NIGHT booking succeeded on same hall & date alongside DAY");

    // TEST 3: Temporary Hold Auto-Expiration
    console.log("\nTest 3: Temporary Hold Auto-Expiration");
    const staleHold = await createBookingWithLock({
      venueId: aman.id,
      hallId: hall.id,
      customerId: customer.id,
      eventDate: testDate3,
      timeSlot: "NIGHT",
      eventType: "HOLUD",
      guestCount: 400,
      status: "ON_HOLD",
      source: "PHONE",
      holdExpiresAt: new Date(Date.now() - 60_000), // already expired
      rentAmount: 90000,
      totalRentPayable: 90000,
    });
    createdBookingIds.push(staleHold.id);

    const expiredCount = await expireStaleHolds();
    await assert(expiredCount >= 1, `Expired ${expiredCount} stale temporary hold(s)`);

    const replacement = await createBookingWithLock({
      venueId: aman.id,
      hallId: hall.id,
      customerId: customer.id,
      eventDate: testDate3,
      timeSlot: "NIGHT",
      eventType: "WEDDING",
      guestCount: 550,
      status: "CONFIRMED",
      source: "WALK_IN",
      rentAmount: 120000,
      totalRentPayable: 120000,
    });
    createdBookingIds.push(replacement.id);
    await assert(Boolean(replacement.id), "New booking acquired slot after stale hold auto-expired");

    // TEST 4: Cross-Tenant Isolation & Financial Reconciliation
    console.log("\nTest 4: Cross-Tenant Isolation & Ledger Reconciliation");
    const amanCustomerPhones = new Set(
      (
        await prisma.customer.findMany({
          where: { venueId: aman.id },
          select: { phone: true },
        })
      ).map((c) => c.phone)
    );
    const leaked = kushiara.customers.some((c) => amanCustomerPhones.has(c.phone));
    await assert(!leaked, "Zero cross-venue customer leakage between Demo Surma and Demo Barak");

    const ledger = computeBookingLedger(210000, 25000, [
      { category: "RENT_ADVANCE", amount: 100000, reversesId: null },
      { category: "RENT_PARTIAL", amount: 50000, reversesId: null },
      { category: "SECURITY_DEPOSIT", amount: 25000, reversesId: null },
      { category: "DEPOSIT_REFUND", amount: 10000, reversesId: null },
    ]);
    await assert(ledger.rentPaid === 150000, "Rent paid sums advance + partial accurately (150,000)");
    await assert(ledger.rentDue === 60000, "Rent due calculated separately from deposit (60,000)");
    await assert(ledger.depositHeld === 15000, "Deposit held tracks collected minus refunded (15,000)");

    console.log("\nALL MVP ACCEPTANCE TESTS PASSED!");
  } finally {
    if (createdBookingIds.length > 0) {
      await prisma.notificationLog.deleteMany({
        where: { bookingId: { in: createdBookingIds } },
      });
      await prisma.hallSlotLock.deleteMany({
        where: { bookingId: { in: createdBookingIds } },
      });
      await prisma.booking.deleteMany({
        where: { id: { in: createdBookingIds } },
      });
    }
    await prisma.$disconnect();
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
