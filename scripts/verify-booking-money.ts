// Booking rules and money checks against a running local app: npm run verify:booking
// Makes its own test hall and removes it at the end, so it can run beside the other checks.
import assert from "node:assert/strict";
import bcrypt from "bcryptjs";
import { prisma } from "../src/lib/prisma";
import { expireStaleHolds } from "../src/lib/booking-engine";
import {
  addDaysTo,
  instalmentSchedule,
  parseInstalmentPlan,
  parsePolicy,
  refundPercent,
  slotTimesProblem,
} from "../src/lib/booking-rules";
import { toAsciiDigits, toIntlPhone } from "../src/lib/phone";
import { calculateBookingEstimate, fromNotebookDate, todayInDhaka } from "../src/lib/pricing";

const BASE = process.env.APP_URL || "http://localhost:3000";
const run = Date.now().toString();
const phone = (n: number) => `013${run.slice(-6)}${String(n).padStart(2, "0")}`;
const slug = `test-hall-${run}`;
const pass = (name: string) => console.log(`  PASS: ${name}`);
let cookie = "";

async function call(path: string, body?: unknown, method = body ? "POST" : "GET", auth = cookie) {
  const res = await fetch(BASE + path, {
    method,
    redirect: "manual",
    headers: { "Content-Type": "application/json", "x-forwarded-for": `rules-${run}`, cookie: auth },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json: any = null;
  try {
    json = JSON.parse(text);
  } catch {}
  return { status: res.status, text, json, cookie: res.headers.get("set-cookie")?.split(";")[0] ?? "" };
}

function pureRules() {
  assert.equal(toAsciiDigits("০১৭১২-৩৪৫৬৭৮ ৫০০০"), "01712-345678 5000");
  assert.equal(toIntlPhone("০১৭১২৩৪৫৬৭৮"), "+8801712345678");
  assert.equal(fromNotebookDate("5/4/2027"), "2027-04-05");
  assert.equal(fromNotebookDate("05-04-2027"), "2027-04-05");
  assert.equal(fromNotebookDate("2027-04-05"), "2027-04-05");
  assert.equal(fromNotebookDate("05-04/2027"), "05-04/2027");
  for (const [typed, stored] of [
    ["01712-345678", "+8801712345678"],
    ["+880 01712345678", "+8801712345678"],
    ["8801712345678", "+8801712345678"],
    ["+44 07911 123456", "+447911123456"],
    ["0044 7911 123456", "+447911123456"],
    ["+353 85 123 4567", "+353851234567"],
    ["+4401712345678", null], // a Bangladeshi number typed under the UK
    ["07911 123456", null],
    ["+44 7911 12345", null],
    ["+8801112345678", null],
    ["", null],
  ] as const) assert.equal(toIntlPhone(typed), stored, typed);

  const times = { dayStart: "10:00", dayEnd: "16:00", nightStart: "18:00", nightEnd: "23:30", cleaningGapMinutes: 120 };
  assert.equal(slotTimesProblem(times), null);
  assert.match(slotTimesProblem({ ...times, dayEnd: "16:30" })!, /day and night/);
  assert.equal(slotTimesProblem({ ...times, nightEnd: "02:00" }), null);
  assert.match(slotTimesProblem({ ...times, nightEnd: "02:00", dayStart: "03:00" })!, /next morning/);
  assert.match(slotTimesProblem({ ...times, dayStart: "25:00" })!, /look like/);

  const policy = parsePolicy(
    JSON.parse('{"tiers":[{"daysBefore":30,"percent":50},{"daysBefore":60,"percent":80}],"venueCancelPercent":100,"disasterPercent":90,"freeDisasterReschedule":true}')
  )!;
  assert.deepEqual(
    [90, 60, 59, 30, 29].map((d) => refundPercent(policy, "CUSTOMER", d)),
    [80, 80, 50, 50, 0]
  );
  assert.throws(() => parsePolicy(JSON.parse('{"tiers":[{"daysBefore":1,"percent":120}],"venueCancelPercent":1,"disasterPercent":1}')));

  assert.throws(() => parseInstalmentPlan(JSON.parse('[{"percent":50,"daysBefore":10}]')), /100/);
  const plan = parseInstalmentPlan(JSON.parse('[{"percent":33,"daysBefore":60},{"percent":33,"daysBefore":30},{"percent":34,"daysBefore":7}]'));
  const schedule = instalmentSchedule(plan, 100_001, "2027-08-01", "2027-06-20", 40_000);
  assert.equal(schedule.reduce((s, i) => s + i.amount, 0), 100_001);
  assert.equal(schedule.reduce((s, i) => s + i.remaining, 0), 60_001);
  assert.equal(schedule[0].dueDate, "2027-06-20");
  assert.equal(schedule[2].dueDate, "2027-07-25");

  const hall = {
    basePriceDay: 100_000, basePriceNight: 100_000, basePriceFullDay: 100_000,
    weekendSurchargePercent: 0, peakSeasonSurchargePercent: 0, lognoSurchargePercent: 0, offSeasonDiscountPercent: 0,
    acIncludedHours: 5, acExtraHourRate: 0, overtimeHourRate: 0,
    chargesJson: [{ id: "a", label: "Generator", amount: 15000, optional: false }],
  };
  const price = (pricesIncludeVat: boolean) =>
    calculateBookingEstimate({
      hall, eventDate: "2027-07-14", timeSlot: "DAY",
      venue: { vatPercent: 15, pricesIncludeVat, defaultSecurityDeposit: 0, specialDatesJson: {} },
    }).breakdown;
  assert.deepEqual([price(false).vatAmount, price(false).total], [17_250, 132_250]);
  assert.deepEqual([price(true).vatAmount, price(true).total], [15_000, 115_000]);
  pass("Slot gaps, refund steps, instalments and VAT are worked out correctly");
}

async function main() {
  assert(/localhost|127\.0\.0\.1/.test(process.env.DATABASE_URL || ""), "Run this on a local database only.");
  pureRules();

  const passwordHash = await bcrypt.hash("test-pass-1", 10);
  const venue = await prisma.venue.create({
    data: {
      name: "Test Rules Hall", slug, status: "VERIFIED", area: "Test", address: "Test", phone: phone(90),
      description: "Test", vatPercent: 10, defaultSecurityDeposit: 5000,
      users: {
        create: [
          { name: "Owner", phone: phone(90), passwordHash, role: "VENUE_OWNER" },
          { name: "Desk", phone: phone(91), passwordHash, role: "RECEPTIONIST" },
        ],
      },
      halls: {
        create: {
          name: "Test Hall", capacityDining: 200, capacityWaiting: 200, capacitySeminar: 200,
          basePriceDay: 100_000, basePriceNight: 120_000, basePriceFullDay: 200_000,
          weekendSurchargePercent: 0, peakSeasonSurchargePercent: 0,
        },
      },
    },
    include: { halls: true },
  });
  const hallId = venue.halls[0].id;
  const date = (n: number) => addDaysTo(todayInDhaka(), 100 + n);
  const login = async (n: number) => (await call("/api/auth/login", { identifier: phone(n), password: "test-pass-1" })).cookie;
  cookie = await login(90);
  assert(cookie, "owner login");

  // --- settings
  assert.equal((await call("/api/dashboard/halls", { id: hallId, dayEnd: "17:30" }, "PATCH")).status, 400);
  const charges = [
    { id: "gen", label: "Generator", amount: 10_000, optional: false },
    { id: "chair", label: "Chairs", amount: 5_000, optional: true },
  ];
  assert.equal(
    (await call("/api/dashboard/halls", { id: hallId, chargesJson: charges, holdHours: 60 }, "PATCH")).status, 200
  );
  const rules = {
    refundPolicyJson: ({
      tiers: [{ daysBefore: 30, percent: 50 }], venueCancelPercent: 100, disasterPercent: 100, freeDisasterReschedule: true,
    }),
    instalmentPlanJson: [{ percent: 40, daysBefore: 90 }, { percent: 60, daysBefore: 10 }],
  };
  assert.equal((await call("/api/dashboard/venue", { instalmentPlanJson: [{ percent: 40, daysBefore: 9 }] }, "PATCH")).status, 400);
  assert.equal((await call("/api/dashboard/venue", rules, "PATCH")).status, 200);
  pass("A slot without the cleaning gap and a plan that is not 100% are refused");

  // --- public booking: rules accepted, same price everywhere
  const request = { acceptTerms: true,
    venueSlug: slug, hallId, eventDate: date(0), timeSlot: "DAY", guestCount: 150,
    customerName: "First Family", customerPhone: phone(1), optionalChargeIds: ["chair"],
  };
  assert.equal((await call("/api/public/bookings", request, "POST", "")).status, 400);
  const made = await call("/api/public/bookings", { ...request, acceptPolicy: true, total: 1 }, "POST", "");
  assert.equal(made.status, 201, made.text);
  const total = 126_500; // (100000 + 10000 + 5000) + 10% VAT
  const token = new URLSearchParams(made.json.trackingUrl.split("?")[1]).get("token");
  const track = async () => (await call(`/api/public/track?ref=${made.json.referenceCode}&token=${token}`)).json.booking;
  let tracked = await track();
  assert.equal(made.json.summary.estimate.breakdown.total, total);
  assert.deepEqual(tracked.breakdown, made.json.summary.estimate.breakdown);
  const saved = await prisma.booking.findUniqueOrThrow({ where: { referenceCode: made.json.referenceCode } });
  assert(saved.policyAcceptedAt);

  const pay = (bookingId: string, category: string, amount: number) =>
    call("/api/dashboard/payments", { bookingId, category, amount, method: "CASH" });
  const first = (await pay(saved.id, "RENT_ADVANCE", 40_000)).json.payment;
  const quote = await call(made.json.quoteUrl);
  const receipt = await call(`/receipt/${first.receiptNumber}?token=${token}`);
  for (const page of [quote, receipt]) {
    assert.equal(page.status, 200);
    for (const text of ["Generator", "Chairs", "1,26,500"]) assert(page.text.includes(text), text);
  }
  assert.equal((await call(`/quote/${made.json.referenceCode}?token=wrong`)).text.includes("First Family"), false);
  pass("Quote, tracker and receipt show the same lines and total; rules must be accepted");

  // --- corrections
  const wrong = (await pay(saved.id, "RENT_PARTIAL", 9_000)).json.payment;
  const correct = (auth = cookie) =>
    call("/api/dashboard/payments", { reversesId: wrong.id, notes: "typed twice" }, "POST", auth);
  assert.equal((await correct(await login(91))).status, 403);
  const tries = await Promise.all([correct(), correct(), correct()]);
  assert.deepEqual(tries.map((r) => r.status).sort(), [201, 409, 409]);
  tracked = await track();
  assert.equal(tracked.ledger.rentPaid, 40_000);
  assert.equal(await prisma.paymentTransaction.count({ where: { bookingId: saved.id } }), 3);
  pass("A wrong payment is cancelled once by a new entry; receptionists cannot do it");

  // --- hold, waitlist, hold expiry
  const patch = (id: string, body: object) => call(`/api/dashboard/bookings/${id}`, body, "PATCH");
  assert.equal((await patch(saved.id, { status: "ON_HOLD" })).status, 200);
  const held = await prisma.booking.findUniqueOrThrow({ where: { id: saved.id } });
  const hours = (held.holdExpiresAt!.getTime() - Date.now()) / 3_600_000;
  assert(hours > 59 && hours <= 60, `hold length ${hours}`);
  await prisma.booking.update({ where: { id: saved.id }, data: { holdExpiresAt: new Date(0) } });
  await expireStaleHolds();
  assert.equal((await prisma.booking.findUniqueOrThrow({ where: { id: saved.id } })).status, "ON_HOLD");
  pass("The hall's hold length is used, and a hold with money on it does not expire by itself");

  const hold = (
    await call("/api/dashboard/bookings", {
      hallId, consent: true, eventDate: date(1), timeSlot: "NIGHT", customerName: "Holder", customerPhone: phone(2), status: "ON_HOLD",
    })
  ).json.booking;
  const join = (n: number, eventDate = date(1)) =>
    call("/api/public/waitlist", { acceptTerms: true, hallId, eventDate, timeSlot: "NIGHT", customerName: `Waiting ${n}`, customerPhone: phone(n) }, "POST", "");
  assert.equal((await join(3)).status, 201);
  assert.equal((await join(3)).status, 201);
  assert.equal((await join(4)).status, 201);
  assert.equal((await join(5, date(50))).status, 409);
  await prisma.booking.update({ where: { id: hold.id }, data: { holdExpiresAt: new Date(0) } });
  await Promise.all([expireStaleHolds(), expireStaleHolds(), expireStaleHolds()]);
  const queue = async () =>
    (await prisma.waitlistEntry.findMany({ where: { hallId }, orderBy: { createdAt: "asc" } })).map((w) => w.status);
  const offers = () => prisma.notificationLog.count({ where: { venueId: venue.id, title: "Waitlist: date is free" } });
  assert.deepEqual([await queue(), await offers()], [["OFFERED", "WAITING"], 1]);
  await prisma.waitlistEntry.updateMany({ where: { hallId, status: "OFFERED" }, data: { offerExpiresAt: new Date(0) } });
  await expireStaleHolds();
  assert.deepEqual([await queue(), await offers()], [["EXPIRED", "OFFERED"], 2]);
  const winner = await call("/api/dashboard/bookings", {
    hallId, consent: true, eventDate: date(1), timeSlot: "NIGHT", customerName: "Waiting 4", customerPhone: phone(4),
  });
  assert.equal(winner.status, 201);
  assert.deepEqual(await queue(), ["EXPIRED", "BOOKED"]);
  pass("An expired hold offers the date to one waiting person at a time, once each");

  // --- date change
  const move = await patch(saved.id, { status: "CONFIRMED" });
  assert.equal(move.status, 200);
  const shown = await patch(saved.id, { timeSlot: "NIGHT" });
  assert.deepEqual([shown.status, shown.json.priceChange], [409, { oldTotal: total, newTotal: total + 22_000 }]);
  assert.equal((await patch(saved.id, { timeSlot: "NIGHT", acceptedTotal: total })).status, 409);
  assert.equal((await patch(saved.id, { timeSlot: "NIGHT", acceptedTotal: total + 22_000 })).status, 200);
  tracked = await track();
  const sum = tracked.breakdown.lines.reduce((s: number, l: { amount: number }) => s + l.amount, 0);
  assert.equal(sum + tracked.breakdown.vatAmount, total + 22_000);
  assert.equal(tracked.ledger.totalRentPayable, total + 22_000);
  assert.equal((await patch(saved.id, { timeSlot: "DAY", disaster: true })).status, 200);
  assert.equal((await track()).ledger.totalRentPayable, total + 22_000);
  pass("A new date shows the price difference first; a disaster move is free");

  // --- cancellation uses the rules saved with the booking
  const harsh = { ...rules.refundPolicyJson, tiers: [] };
  assert.equal((await call("/api/dashboard/venue", { refundPolicyJson: harsh }, "PATCH")).status, 200);
  const cancelled = await patch(saved.id, { status: "CANCELLED", cancelReason: "CUSTOMER" });
  assert.equal(cancelled.json.booking.refundDueAmount, 20_000);
  assert.equal((await pay(saved.id, "RENT_REFUND", 20_001)).status, 400);
  const refunds = await Promise.all([1, 2, 3].map(() => pay(saved.id, "RENT_REFUND", 20_000)));
  assert.deepEqual(refunds.map((r) => r.status).sort(), [201, 400, 400]);
  pass("Changing the hall's rules leaves old bookings alone, and the refund follows the saved rules");

  // --- phone booking and notebook import
  const desk = { consent: true, hallId, eventDate: date(2), timeSlot: "DAY", customerName: "Phone Guest", customerPhone: phone(6), source: "PHONE" };
  assert.equal((await call("/api/dashboard/bookings", { ...desk, guestCount: 500 })).status, 400);
  assert.equal((await call("/api/dashboard/bookings", { ...desk, eventDate: "2025-01-01" })).status, 400);
  assert.equal((await call("/api/dashboard/bookings", { ...desk, customTotalRent: "abc" })).status, 400);
  const quick = await call("/api/dashboard/bookings", { ...desk, advanceAmount: "30000", customTotalRent: "90000" });
  assert.equal(quick.status, 201, quick.text);
  const row = (await call("/api/dashboard/bookings")).json.bookings.find((b: { id: string }) => b.id === quick.json.booking.id);
  assert.deepEqual([row.totalRentPayable, row.ledger.rentPaid, row.ledger.rentDue], [90_000, 30_000, 60_000]);
  // a refused booking must not add or rename a customer
  for (const customerPhone of [phone(6), phone(12)]) {
    assert.equal((await call("/api/dashboard/bookings", { ...desk, customerName: `Refused ${run}`, customerPhone })).status, 409);
  }
  assert.equal(await prisma.customer.count({ where: { name: `Refused ${run}` } }), 0);

  const text = [
    `${date(3)}, night, Imported One, ${phone(7)}, 10000, 80000`,
    `${date(3)}, NIGHT, Same Slot, ${phone(8)}`,
    `2025-01-01, DAY, Old, ${phone(8)}`,
    `${date(4)}, FULL DAY, No Amounts, ${phone(9)}`,
    `${date(5)}, DAY, Comma Amount, ${phone(9)}, 10,000, 80,000`,
  ].join("\n");
  const imported = (await call("/api/dashboard/bookings/import", { hallId, text })).json.results;
  assert.deepEqual(imported.map((r: { ok: boolean }) => r.ok), [true, false, false, true, false]);
  pass("Phone bookings save the advance; import adds good lines and explains bad ones");

  // --- booking from abroad
  const ukPhone = `+447${run.slice(-9)}`;
  const abroad = {
    ...request, eventDate: date(10), acceptPolicy: true, customerName: "London Family", customerPhone: ukPhone.replace("+44", "+44 0"),
    representativeName: "Local Uncle", representativePhone: phone(11), videoCallRequested: true,
  };
  for (const bad of [{ representativeName: "" }, { representativePhone: "" }, { representativePhone: "+447911123456" }]) {
    assert.equal((await call("/api/public/bookings", { ...abroad, ...bad }, "POST", "")).status, 400);
  }
  const fromUk = await call("/api/public/bookings", abroad, "POST", "");
  assert.equal(fromUk.status, 201, fromUk.text);
  const listed = (await call("/api/dashboard/bookings")).json.bookings.find(
    (b: { referenceCode: string }) => b.referenceCode === fromUk.json.referenceCode
  );
  assert.deepEqual(
    [listed.customer.phone, listed.representativeName, listed.representativePhone, listed.videoCallRequested],
    [ukPhone, "Local Uncle", `+88${phone(11)}`, true]
  );
  assert(listed.whatsappUrl.startsWith(`https://wa.me/${ukPhone.slice(1)}?`));
  const byPhone = (typed: string) =>
    call(`/api/public/track?ref=${fromUk.json.referenceCode}&phone=${encodeURIComponent(typed)}`, undefined, "GET", "");
  assert.equal((await byPhone(ukPhone)).status, 200);
  assert.equal((await byPhone(phone(1))).status, 404);
  const waiting = await call("/api/public/waitlist", { acceptTerms: true,
    hallId, eventDate: date(2), timeSlot: "DAY", customerName: "London Family", customerPhone: ukPhone,
  }, "POST", "");
  assert.equal(waiting.status, 201, waiting.text);
  pass("A UK number books with a representative in Bangladesh, and can track and join the waitlist");
  console.log("\nALL BOOKING AND MONEY CHECKS PASSED");
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.auditLog.deleteMany({ where: { venue: { slug } } });
    await prisma.venue.deleteMany({ where: { slug } });
    await prisma.$disconnect();
  });
