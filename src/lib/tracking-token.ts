import crypto from "crypto";

const sha256 = (value: string) => crypto.createHash("sha256").update(value).digest("hex");

/**
 * The secret part of a booking's link, worked out from the id so the database holds nothing that opens a booking.
 * shortcut: changing JWT_SECRET breaks links already sent; give links their own secret if that key must rotate.
 */
export function trackingToken(bookingId: string): string {
  const secret = process.env.JWT_SECRET || "";
  if (secret.length < 32) throw new Error("JWT_SECRET must be set to a random value of at least 32 characters.");
  return crypto.createHmac("sha256", secret).update(`track:${bookingId}`).digest("hex").slice(0, 32);
}

export function isTrackingToken(booking: { id: string; trackingTokenHash: string | null }, token: string | undefined): boolean {
  if (!token) return false;
  const expected = Buffer.from(trackingToken(booking.id));
  const given = Buffer.from(token);
  if (given.length === expected.length && crypto.timingSafeEqual(given, expected)) return true;
  // Links sent before tokens were derived: only their hash is kept.
  return booking.trackingTokenHash === sha256(token);
}
