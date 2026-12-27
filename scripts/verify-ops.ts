// Checks storage, the background job and alerts: npm run verify:ops
// Needs a local database and a server on APP_URL (default http://localhost:3000).
import assert from "node:assert/strict";
import { inspect } from "node:util";
import { sendErrorAlert } from "../src/lib/alerts";
import { createBookingWithLock } from "../src/lib/booking-engine";
import { prisma } from "../src/lib/prisma";
import * as storage from "../src/lib/storage";

const BASE = process.env.APP_URL || "http://localhost:3000";
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64"
);
const pass = (name: string) => console.log(`  PASS: ${name}`);
const skip = (name: string) => console.log(`  SKIP: ${name}`);

async function checkCron() {
  const cron = (authorization?: string) =>
    fetch(`${BASE}/api/cron`, { headers: authorization ? { authorization } : {} });
  for (const bad of [undefined, "Bearer ", "Bearer undefined", "Bearer wrong"]) {
    assert.equal((await cron(bad)).status, 401, `cron accepted: ${bad}`);
  }
  pass("Background job refuses callers without the secret");

  assert(process.env.CRON_SECRET, "Set CRON_SECRET in .env first.");
  const customer = await prisma.customer.findFirstOrThrow({ include: { venue: { include: { halls: true } } } });
  const hold = await createBookingWithLock({
    venueId: customer.venueId,
    hallId: customer.venue.halls[0].id,
    customerId: customer.id,
    eventDate: "2031-03-03",
    timeSlot: "NIGHT",
    eventType: "WEDDING",
    guestCount: 100,
    status: "ON_HOLD",
    source: "WALK_IN",
    rentAmount: 1000,
    totalRentPayable: 1000,
    holdExpiresAt: new Date(Date.now() - 1000),
  });
  try {
    assert.equal((await cron(`Bearer ${process.env.CRON_SECRET}`)).status, 200);
    const after = await prisma.booking.findUniqueOrThrow({ where: { id: hold.id }, include: { slotLocks: true } });
    assert.deepEqual([after.status, after.slotLocks.length], ["CANCELLED", 0]);
    pass("Background job ends an expired hold and frees the date");
  } finally {
    await prisma.notificationLog.deleteMany({ where: { bookingId: hold.id } });
    await prisma.booking.delete({ where: { id: hold.id } });
  }
}

async function checkStorage() {
  // Example from Cloudinary's signature documentation
  assert.equal(
    storage.signCloudinaryParams({ timestamp: "1315060510", public_id: "sample_image", eager: "w_400,h_300,c_pad|w_260,h_200,c_crop" }, "abcd"),
    "bfd09f95f331f558cbd1320e67aa8d488770583e"
  );
  pass("Private links are signed the way Cloudinary expects");

  const realUrl = process.env.CLOUDINARY_URL;
  for (const typo of ["CLOUDINARY_URL=cloudinary://key:hidden@cloud", "cloudinary//key:hidden@cloud", "cloudinary://<key>:hidden@cloud"]) {
    process.env.CLOUDINARY_URL = typo;
    assert.throws(() => storage.privateDocumentUrl("a", "pdf"), (err) => !inspect(err).includes("hidden"));
  }
  process.env.CLOUDINARY_URL = realUrl ?? "";
  pass("A mistyped Cloudinary key is refused without showing the secret");
  if (!storage.isCloudStorageReady()) return skip("Cloudinary upload (set CLOUDINARY_URL)");

  const file = new Blob([PNG], { type: "image/png" });
  const uploaded: Record<string, string>[] = [];
  try {
    const photoUrl = await storage.uploadPhoto("verify-ops", file);
    const photoId = photoUrl.match(/venueflow\/photos\/.+(?=\.\w+$)/)![0];
    uploaded.push({ public_id: photoId });
    const paper = await storage.uploadPrivateDocument("verify-ops", file);
    uploaded.push({ public_id: paper.publicId, type: "authenticated" });

    assert.equal((await fetch(photoUrl)).status, 200);
    pass("Photo is uploaded and public");

    const publicGuess = photoUrl.replace(photoId, paper.publicId);
    assert.notEqual((await fetch(publicGuess)).status, 200);
    assert.notEqual((await fetch(publicGuess.replace("/upload/", "/authenticated/"))).status, 200);
    const link = storage.privateDocumentUrl(paper.publicId, paper.format);
    assert.equal((await fetch(link)).status, 200);
    assert.notEqual((await fetch(link.replace(/signature=./, "signature=x"))).status, 200);
    const expired = storage.privateDocumentUrl(paper.publicId, paper.format, -60);
    assert.notEqual((await fetch(expired)).status, 200);
    pass("Private paper opens only with a valid, unexpired link");
  } finally {
    for (const item of uploaded) await storage.callCloudinary("destroy", { ...item, invalidate: "true" });
  }
}

async function main() {
  assert(/localhost|127\.0\.0\.1/.test(process.env.DATABASE_URL || ""), "Run this on a local database only.");
  await checkCron();
  await checkStorage();
  if (process.env.DISCORD_ALERT_WEBHOOK_URL) {
    await sendErrorAlert(new Error("test"), "verify:ops (this is only a test)");
    console.log("  SENT: test alert, check that it arrived in Discord");
  } else {
    skip("Test alert (set DISCORD_ALERT_WEBHOOK_URL)");
  }
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
