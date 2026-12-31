// Security checks against a running local app: npm run verify:security
// Needs db:dev, db:migrate, db:seed and a server on APP_URL (default http://localhost:3000).
import assert from "node:assert/strict";
import { SignJWT } from "jose";
import { createHash } from "node:crypto";
import { prisma } from "../src/lib/prisma";
import { POLICY_VERSION } from "../src/lib/legal";
import { visibleTags } from "../src/lib/hall-facts";
import { matchTotpStep, totpCode } from "../src/lib/totp";
import { isTrackingToken, trackingToken } from "../src/lib/tracking-token";

const BASE = process.env.APP_URL || "http://localhost:3000";
const run = Date.now().toString();
const ip = `test-${run}`;
const phoneA = `018${run.slice(-8)}`;
const phoneB = `019${run.slice(-8)}`;
const phoneC = `016${run.slice(-8)}`;

async function call(path: string, body?: unknown, cookie = "", method = body ? "POST" : "GET") {
  const res = await fetch(BASE + path, {
    method,
    redirect: "manual",
    headers: { "Content-Type": "application/json", "x-forwarded-for": ip, cookie },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json: any = null;
  try {
    json = JSON.parse(text);
  } catch {}
  return { status: res.status, text, json, headers: res.headers, cookie: res.headers.get("set-cookie")?.split(";")[0] ?? "" };
}
const login = (identifier: string, password: string, otpCode?: string) =>
  call("/api/auth/login", { identifier, password, otpCode });
const pass = (name: string) => console.log(`  PASS: ${name}`);

async function main() {
  assert(/localhost|127\.0\.0\.1/.test(process.env.DATABASE_URL || ""), "Run this on a local database only.");

  // RFC 6238 test vector
  const rfc = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";
  assert.equal(totpCode(rfc, 1), "287082");
  assert.equal(matchTotpStep(rfc, "287082", 59_000), 1);
  assert.equal(matchTotpStep(rfc, "287082", 200_000), null);
  pass("Authenticator codes match RFC 6238 and expire");

  const owner = (await login("owner@surma.example", "Venue@123")).cookie;
  assert(owner, "owner login");

  // --- accounts
  const created = await call("/api/dashboard/staff", { name: "Test Staff", phone: phoneA, role: "RECEPTIONIST", password: "first-pass-1" }, owner);
  assert.equal(created.status, 201);
  const staffId = created.json.user.id;
  let staff = (await login(phoneA, "first-pass-1")).cookie;

  assert.equal((await call("/api/auth/2fa", { action: "setup", password: "wrong" }, staff)).status, 400);
  const { secret } = (await call("/api/auth/2fa", { action: "setup", password: "first-pass-1" }, staff)).json;
  const step = Math.floor(Date.now() / 30_000);
  const enabled = await call("/api/auth/2fa", { action: "enable", password: "first-pass-1", code: totpCode(secret, step) }, staff);
  assert.equal(enabled.status, 200);
  assert.equal((await call("/api/auth/me", undefined, staff)).status, 401);
  pass("Turning on 2FA signs out older sessions");

  const asked = await login(phoneA, "first-pass-1");
  assert.equal(asked.json.requires2FA, true);
  assert.equal(asked.cookie, "");
  assert.equal((await login(phoneA, "first-pass-1", "123456")).status, 401);
  const next = totpCode(secret, step + 1);
  const ok = await login(phoneA, "first-pass-1", next);
  assert.equal(ok.status, 200);
  assert.equal((await login(phoneA, "first-pass-1", next)).status, 401);
  pass("2FA rejects the old demo code and a reused code");

  staff = ok.cookie;
  assert.equal((await call("/api/auth/me", undefined, staff)).status, 200);
  assert.equal((await call("/api/dashboard/staff", { id: staffId, isActive: false }, owner, "PATCH")).status, 200);
  assert.equal((await call("/api/auth/me", undefined, staff)).status, 401);
  pass("Deactivated staff lose access at once");

  const admin = await prisma.user.findFirstOrThrow({ where: { role: "SUPER_ADMIN" } });
  const forged = await new SignJWT({ userId: admin.id, role: "SUPER_ADMIN", sessionVersion: admin.sessionVersion })
    .setProtectedHeader({ alg: "HS256" })
    .setExpirationTime("1h")
    .sign(new TextEncoder().encode("venueflow-bevelum-it-mvp-secret-key-2026"));
  assert.equal((await call("/api/admin/venues", undefined, `vf_session=${forged}`)).status, 401);
  assert.equal((await call("/api/admin/venues", undefined, owner)).status, 403);
  pass("Session signed with the old public secret is refused; owner cannot use admin API");

  const statuses: number[] = [];
  for (let i = 0; i < 16; i++) statuses.push((await login(`nobody-${run}@x.example`, "bad")).status);
  assert.deepEqual([statuses[14], statuses[15]], [401, 429]);
  pass("Login is blocked after 15 attempts on one account");

  // --- tracker, receipt, public page
  const seeded = await prisma.booking.findUniqueOrThrow({
    where: { referenceCode: "VF-2612-AMN1" },
    include: { customer: true, payments: true, venue: true },
  });
  // A link sent before tokens were derived is matched by its stored hash.
  const old = { id: "x", trackingTokenHash: createHash("sha256").update("old-link").digest("hex") };
  assert(isTrackingToken(old, "old-link") && !isTrackingToken(old, "other") && !isTrackingToken(old, old.trackingTokenHash));
  const track = "/api/public/track?ref=VF-2612-AMN1";
  const blind = await call(track);
  assert.equal(blind.status, 404);
  assert(!blind.text.includes("3344"));
  assert.equal((await call(`${track}&phone=01700000009`)).status, 404);
  assert.equal((await call(`${track}&phone=01715223344`)).status, 200);
  assert.equal((await call(`${track}&token=${trackingToken(seeded.id)}`)).status, 200);
  const receipt = `/receipt/${seeded.payments[0].receiptNumber}`;
  assert(!(await call(`${receipt}?digits=3344`)).text.includes(seeded.customer.name));
  assert((await call(`${receipt}?token=${trackingToken(seeded.id)}`)).text.includes(seeded.customer.name));
  pass("Tracker and receipts open only with the full phone number or secret link");

  const page = await call(`/v/${seeded.venue.slug}`);
  assert.equal(page.status, 200);
  assert(!page.text.includes(seeded.venue.kycTinNumber!) && !page.text.includes("kycNotes"));
  assert.equal(page.headers.get("x-frame-options"), "DENY");
  pass("Public venue page has no KYC data");

  // --- public booking rules
  const halls = await prisma.hall.findMany({ where: { venueId: seeded.venueId }, orderBy: { capacityDining: "desc" } });
  const pkg = await prisma.eventPackage.findFirstOrThrow({ where: { hallId: halls[0].id } });
  const good = { venueSlug: seeded.venue.slug, hallId: halls[0].id, eventDate: "2027-09-14", timeSlot: "NIGHT", guestCount: 300, customerName: "Test Customer", customerPhone: phoneB, acceptTerms: true, consent: true };
  const bad = {
    "past date": { eventDate: "2025-01-01" },
    "impossible date": { eventDate: "2027-02-31" },
    "too many guests": { guestCount: 99999 },
    "package for another slot": { packageId: pkg.id, timeSlot: "FULL_DAY" },
    "package for another hall": { packageId: pkg.id, hallId: halls[1].id },
  };
  // One phone may only try 5 times an hour, so each bad request uses its own number.
  let n = 10;
  for (const [name, change] of Object.entries(bad)) {
    const r = await call("/api/public/bookings", { ...good, customerPhone: `017${run.slice(-6)}${n++}`, ...change });
    assert.equal(r.status, 400, `${name}: ${r.text}`);
  }
  pass("Bad dates, guest counts and packages are refused");

  assert.equal((await call("/api/public/bookings", { ...good, packageId: pkg.id })).status, 201);
  assert.equal((await call("/api/public/bookings", { ...good, customerName: "Impostor", customerWhatsapp: "01700000009" })).status, 201);
  const customer = await prisma.customer.findFirstOrThrow({ where: { phone: `+88${phoneB}` } });
  assert.deepEqual([customer.name, customer.whatsapp], ["Test Customer", `+88${phoneB}`]);
  const names = await prisma.booking.findMany({ where: { customerId: customer.id }, select: { customerName: true } });
  assert.deepEqual(names.map((b) => b.customerName).sort(), ["Impostor", "Test Customer"]);
  pass("A stranger's request cannot change an existing customer's contact details");

  // --- owner-entered prices and capacities
  const numbers = { capacityDining: 210, capacityWaiting: 220, capacitySeminar: 230, basePriceDay: 41000, basePriceNight: 42000, basePriceFullDay: 43000 };
  const signup = { ownerName: "Test Owner", phone: phoneC, password: "first-pass-1", venueName: `Test Venue ${run}`, area: "Test", address: "Test" };
  for (const key of Object.keys(numbers)) {
    for (const value of [undefined, "", 0, -5, "abc"]) {
      const r = await call("/api/dashboard/halls", { name: "Test Hall", ...numbers, [key]: value }, owner);
      assert.equal(r.status, 400, `hall ${key}=${value}: ${r.text}`);
    }
  }
  assert.equal((await call("/api/auth/register-venue", signup)).status, 400);
  assert.equal(await prisma.user.count({ where: { phone: phoneC } }), 0);
  const registered = await call("/api/auth/register-venue", { ...signup, ...numbers, acceptTerms: true });
  assert.equal(registered.status, 201, registered.text);
  const newVenue = await prisma.venue.findUniqueOrThrow({ where: { id: registered.json.venue.id }, include: { halls: true } });
  const [newHall] = newVenue.halls;
  assert.deepEqual({ ...newHall, ...numbers }, newHall);
  assert.deepEqual(
    [newHall.weekendSurchargePercent, newHall.peakSeasonSurchargePercent, newHall.lognoSurchargePercent, newHall.offSeasonDiscountPercent, newHall.acIncludedHours, newHall.acExtraHourRate, newHall.overtimeHourRate, newHall.sizeSqFt, newVenue.defaultSecurityDeposit, newVenue.coverImageUrl],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, null]
  );
  const patch = (change: object) => call("/api/dashboard/halls", { id: newHall.id, ...change }, registered.cookie, "PATCH");
  assert.equal((await patch({ basePriceDay: "" })).status, 400);
  const patched = (await patch({ weekendSurchargePercent: 12.5 })).json.hall;
  assert.deepEqual([patched.weekendSurchargePercent, patched.basePriceDay], [12.5, 41000]);
  await prisma.hall.update({ where: { id: newHall.id }, data: { basePriceDay: 0 } });
  assert.equal((await patch({ images: [] })).status, 200, "an old hall with a 0 rent can still be changed");
  for (const price of [undefined, 1e12]) {
    assert.equal((await call("/api/dashboard/packages", { name: "Test Package", price }, registered.cookie)).status, 400);
  }
  assert.equal((await call("/api/dashboard/upload", { not: "a file" }, registered.cookie)).status, 400);
  pass("No capacity, rent or surcharge is saved unless the owner typed it");

  // --- money
  const booking = (await call("/api/dashboard/bookings", { ...good, status: "CONFIRMED" }, owner)).json.booking;
  const pay = (category: string, amount: number) =>
    call("/api/dashboard/payments", { bookingId: booking.id, category, amount, method: "CASH" }, owner);
  assert.equal((await pay("SECURITY_DEPOSIT", 25000)).status, 201);
  const refunds = await Promise.all([1, 2, 3, 4, 5].map(() => pay("DEPOSIT_REFUND", 25000)));
  assert.deepEqual(refunds.map((r) => r.status).sort(), [201, 400, 400, 400, 400]);
  pass("Five refunds at once pay the deposit back only once");

  // --- verified hall details
  const adminCookie = (await login("01700000000", "Admin@123")).cookie;
  const hall = await prisma.hall.findFirstOrThrow({ where: { venue: { slug: "demo-surma-convention-center" } } });
  const answer = (facts: object) => call("/api/dashboard/halls", { id: hall.id, facts }, owner, "PATCH");
  const check = (value: string, cookie = adminCookie) =>
    call("/api/admin/venues", { hallId: hall.id, fact: "parkingCount", value, verified: true }, cookie, "PATCH");
  const checked = async () =>
    ((await prisma.hall.findUniqueOrThrow({ where: { id: hall.id } })).verifiedJson as Record<string, string>).parkingCount;

  assert.equal((await answer({ lift: "maybe" })).status, 400);
  assert.equal((await answer({ parkingCount: "40", lift: "yes" })).status, 200);
  assert.equal((await check("40", owner)).status, 403);
  assert.equal((await check("39")).status, 409);
  assert.equal((await check("40")).status, 200);
  assert(await checked());
  assert.equal((await answer({ parkingCount: "40", lift: "no" })).status, 200);
  assert(await checked(), "an unchanged answer stays verified");

  const publicPage = (await call("/v/demo-surma-convention-center")).text;
  assert(publicPage.includes("Not verified") && publicPage.includes("verifiedJson"));
  for (const text of [publicPage, (await call("/api/dashboard/halls", undefined, owner)).text]) {
    assert(!/verifiedBy|CheckedBy/.test(text), "who checked a fact is for admins only");
  }
  assert((await call("/api/admin/venues", undefined, adminCookie)).text.includes("verifiedByJson"));

  assert.equal((await answer({ parkingCount: "10" })).status, 200);
  assert.equal(await checked(), undefined);
  await prisma.hall.update({ where: { id: hall.id }, data: { factsJson: {} } });
  pass("Hall details are verified by admins only, and a changed answer loses its mark");

  // --- status changes, money limits and bad input
  const eventDate = new Date(Date.now() + 500 * 86_400_000).toISOString().slice(0, 10);
  const request = { hallId: hall.id, eventDate, timeSlot: "NIGHT", customerName: "Limits", customerPhone: phoneB, status: "CONFIRMED", consent: true };
  for (const guestCount of [0, -5, "abc"]) {
    assert.equal((await call("/api/dashboard/bookings", { ...request, guestCount }, owner)).status, 400);
  }
  const made = (await call("/api/dashboard/bookings", request, owner)).json.booking;
  const change = async (body: object) => (await call(`/api/dashboard/bookings/${made.id}`, body, owner, "PATCH")).status;
  const payFor = async (amount: number, category = "RENT_ADVANCE", extra = {}) =>
    (await call("/api/dashboard/payments", { bookingId: made.id, category, amount, method: "CASH", ...extra }, owner)).status;
  assert.equal(await change({ status: "COMPLETED" }), 400);
  assert.equal(await change({ status: "ON_HOLD", holdHours: -5 }), 400);
  assert.equal(await payFor(made.totalRentPayable + 1), 400);
  assert.equal(await payFor(3_000_000_000), 400);
  assert.equal(await payFor(100, "RENT_ADVANCE", { paidAt: "2090-01-01" }), 400);
  assert.equal(await change({ status: "CANCELLED" }), 200);
  assert.equal(await change({ status: "CONFIRMED" }), 400);
  assert.equal(await change({ eventDate }), 200, "nothing moved, so nothing to refuse");
  assert.equal(await change({ timeSlot: "DAY" }), 400);
  assert.equal(await payFor(100), 400);
  const listed = (await call("/api/dashboard/bookings", undefined, owner)).json.bookings.find((b: any) => b.id === made.id);
  assert.equal(listed.ledger.rentDue, 0);
  pass("Finished bookings stay finished, money has limits, and nothing is due after a cancellation");

  for (const body of [{ name: " " }, { phone: "abc" }]) {
    assert.equal((await call("/api/dashboard/venue", body, owner, "PATCH")).status, 400);
  }
  assert.equal((await call("/api/dashboard/halls", { id: hall.id, name: "" }, owner, "PATCH")).status, 400);
  assert.equal((await call("/api/dashboard/venue", { defaultSecurityDeposit: 1e12 }, owner, "PATCH")).status, 400);
  assert.deepEqual(visibleTags(["Parking (120 cars)", "Stage", "Elevator"], { parkingCount: "40" }), ["Stage", "Elevator"]);
  pass("Blank names and bad numbers are refused, and old tags cannot contradict a fact");

  // --- legal pages, consent and deletion requests
  for (const doc of ["terms", "privacy", "refund"]) {
    for (const query of ["", "?lang=bn"]) assert.equal((await call(`/legal/${doc}${query}`)).status, 200);
  }
  assert.equal((await call("/legal/nothing")).status, 404);
  assert.equal((await call("/api/public/bookings", { ...good, eventDate: "2027-09-20", customerPhone: phoneC, acceptTerms: false })).status, 400);
  const agreed = await call("/api/public/bookings", { ...good, eventDate: "2027-09-20", customerPhone: phoneC });
  assert.equal(agreed.status, 201);
  const stored = await prisma.booking.findUniqueOrThrow({ where: { referenceCode: agreed.json.referenceCode } });
  assert(stored.consentAt && stored.consentVersion === POLICY_VERSION);
  assert.equal((await call("/api/dashboard/bookings", { ...request, eventDate: "2027-09-21", consent: false }, owner)).status, 400);
  assert.equal((await call("/api/public/data-requests", { name: "Ask", phone: "abc" })).status, 400);
  assert.equal((await call("/api/public/data-requests", { name: `Ask ${run}`, phone: phoneC })).status, 201);
  const open = await prisma.dataRequest.findFirstOrThrow({ where: { name: `Ask ${run}` } });
  const handle = (cookie: string) => call("/api/admin/venues", { dataRequestId: open.id }, cookie, "PATCH");
  assert.equal((await handle(owner)).status, 403);
  assert.equal((await handle(adminCookie)).status, 200);
  await prisma.dataRequest.delete({ where: { id: open.id } });
  const taken = { hallId: halls[0].id, eventDate: "2027-09-23", timeSlot: "NIGHT", customerName: "Waiting", customerPhone: phoneC };
  assert.equal((await call("/api/dashboard/bookings", { ...good, ...taken, status: "CONFIRMED" }, owner)).status, 201);
  assert.equal((await call("/api/public/waitlist", taken)).status, 400);
  assert.equal((await call("/api/public/waitlist", { ...taken, acceptTerms: true })).status, 201);
  const queued = await prisma.waitlistEntry.findFirstOrThrow({ where: { hallId: halls[0].id, name: "Waiting" }, orderBy: { createdAt: "desc" } });
  assert(queued.consentAt && queued.consentVersion === POLICY_VERSION);
  await prisma.waitlistEntry.delete({ where: { id: queued.id } });
  pass("Legal pages are live, consent is saved with a booking, and only an admin handles deletion requests");
  const mine = await prisma.eventPackage.findFirstOrThrow({ where: { hallId: halls[0].id } });
  const pkgChange = { id: mine.id, name: mine.name, price: mine.price + 1 };
  assert.equal((await call("/api/dashboard/packages", pkgChange, owner, "PATCH")).status, 200);
  assert.equal((await prisma.eventPackage.findUniqueOrThrow({ where: { id: mine.id } })).price, mine.price + 1);
  assert.equal((await call("/api/dashboard/packages", { ...pkgChange, price: 0 }, owner, "PATCH")).status, 400);
  assert.equal((await call("/api/dashboard/packages", pkgChange, "", "PATCH")).status, 401);
  const other = await prisma.venue.findFirstOrThrow({ where: { id: { not: mine.venueId } } });
  const theirs = await prisma.eventPackage.create({ data: { venueId: other.id, name: "Theirs", eventType: "WEDDING", slotType: "DAY", price: 100 } });
  assert.equal((await call("/api/dashboard/packages", { ...pkgChange, id: theirs.id }, owner, "PATCH")).status, 404);
  await prisma.eventPackage.delete({ where: { id: theirs.id } });
  assert.equal((await call("/api/dashboard/packages", { ...pkgChange, nameBn: "নতুন নাম" }, owner, "PATCH")).status, 200);
  assert.equal((await prisma.eventPackage.findUniqueOrThrow({ where: { id: mine.id } })).nameBn, "নতুন নাম");
  await prisma.eventPackage.update({ where: { id: mine.id }, data: { price: mine.price, nameBn: mine.nameBn } });
  assert.equal((await call("/api/dashboard/venue", { announcement: "x".repeat(501) }, owner, "PATCH")).status, 400);
  assert.equal((await call("/api/dashboard/venue", { announcement: `Notice ${run}` }, owner, "PATCH")).status, 200);
  const home = await prisma.venue.findUniqueOrThrow({ where: { id: mine.venueId } });
  assert((await call(`/v/${home.slug}`)).text.includes(`Notice ${run}`));
  assert.equal((await call("/api/dashboard/venue", { announcement: "" }, owner, "PATCH")).status, 200);
  assert.equal((await call("/api/public/venues?budget=1")).json.venues.length, 0);
  assert((await call("/api/public/venues?budget=100000000")).json.venues.length > 0);
  pass("Package editing stays inside the venue, the announcement shows, and the budget filter works");
  console.log("\nALL SECURITY CHECKS PASSED");
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.booking.deleteMany({ where: { customer: { phone: `+88${phoneB}` } } });
    await prisma.customer.deleteMany({ where: { phone: `+88${phoneB}` } });
    await prisma.user.deleteMany({ where: { phone: phoneA } });
    const testVenue = { venue: { users: { some: { phone: phoneC } } } };
    await prisma.auditLog.deleteMany({ where: testVenue });
    await prisma.venue.deleteMany({ where: testVenue.venue });
    await prisma.$disconnect();
  });
