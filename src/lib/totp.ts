import crypto from "crypto";

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const STEP_SECONDS = 30;

export function generateTotpSecret(): string {
  // 32 random bytes, 5 bits kept from each: a 160-bit base32 secret
  return Array.from(crypto.randomBytes(32), (b) => ALPHABET[b & 31]).join("");
}

function decodeBase32(secret: string): Buffer {
  const bits = Array.from(secret, (c) => ALPHABET.indexOf(c).toString(2).padStart(5, "0")).join("");
  return Buffer.from((bits.match(/.{8}/g) ?? []).map((b) => parseInt(b, 2)));
}

export function totpCode(secret: string, step: number): string {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const mac = crypto.createHmac("sha1", decodeBase32(secret)).update(counter).digest();
  const offset = mac[mac.length - 1] & 15;
  return String((mac.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}

/** Returns the matching time step (one step of clock drift allowed), or null. */
export function matchTotpStep(secret: string, code: string, now = Date.now()): number | null {
  const current = Math.floor(now / 1000 / STEP_SECONDS);
  return [current, current - 1, current + 1].find((s) => totpCode(secret, s) === code) ?? null;
}

export function totpUri(secret: string, account: string): string {
  return `otpauth://totp/VenueFlow:${encodeURIComponent(account)}?secret=${secret}&issuer=VenueFlow`;
}
