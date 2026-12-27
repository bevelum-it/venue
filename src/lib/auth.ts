import bcrypt from "bcryptjs";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import type { Prisma, User } from "@prisma/client";
import { prisma } from "./prisma";
import { rateLimit } from "./rate-limit";
import { matchTotpStep } from "./totp";

export type UserRole =
  | "SUPER_ADMIN"
  | "VENUE_OWNER"
  | "VENUE_MANAGER"
  | "RECEPTIONIST"
  | "FINANCE_STAFF";

export interface SessionPayload {
  userId: string;
  name: string;
  email: string | null;
  phone: string;
  role: UserRole;
  venueId: string | null;
  venueSlug: string | null;
  venueName: string | null;
  twoFactorEnabled: boolean;
}

export const MIN_PASSWORD_LENGTH = 8;

const SESSION_COOKIE = "vf_session";

function getJwtSecret(): Uint8Array {
  const secret = process.env.JWT_SECRET || "";
  if (secret.length < 32) {
    throw new Error("JWT_SECRET must be set to a random value of at least 32 characters.");
  }
  return new TextEncoder().encode(secret);
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

/** Reads the account fresh each time, so deactivation and role changes apply at once. */
export async function getSession(): Promise<SessionPayload | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const secret = getJwtSecret();
  const payload = await jwtVerify(token, secret, { algorithms: ["HS256"] }).then(
    (r) => r.payload,
    () => null
  );
  if (!payload?.userId) return null;

  const user = await prisma.user.findUnique({
    where: { id: String(payload.userId) },
    include: { venue: { select: { slug: true, name: true } } },
  });
  if (!user?.isActive || user.sessionVersion !== payload.sessionVersion) return null;
  return {
    userId: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    role: user.role as UserRole,
    venueId: user.venueId,
    venueSlug: user.venue?.slug ?? null,
    venueName: user.venue?.name ?? null,
    twoFactorEnabled: user.twoFactorEnabled,
  };
}

export async function setSessionCookie(user: Pick<User, "id" | "sessionVersion">): Promise<void> {
  const token = await new SignJWT({ userId: user.id, sessionVersion: user.sessionVersion })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(getJwtSecret());
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
}

/** Saves a security change, signs out every other device and keeps this one signed in. */
export async function startNewSession(userId: string, data: Prisma.UserUpdateInput): Promise<void> {
  const user = await prisma.user.update({
    where: { id: userId },
    data: { ...data, sessionVersion: { increment: 1 } },
  });
  await setSessionCookie(user);
}

/** Re-checks the signed-in user's password before a security change. */
export async function requirePassword(password: string): Promise<User> {
  const session = await requireAuth();
  await rateLimit("reauth", session.userId, 10, 15 * 60);
  const user = await prisma.user.findUniqueOrThrow({ where: { id: session.userId } });
  if (!(await verifyPassword(password, user.passwordHash))) {
    throw new AuthError("Current password is incorrect.", 400);
  }
  return user;
}

/** Checks an authenticator code and burns it, so it cannot be used twice. */
export async function consumeTotp(user: User, code: string): Promise<boolean> {
  const step = user.twoFactorSecret ? matchTotpStep(user.twoFactorSecret, code) : null;
  if (step === null) return false;
  const { count } = await prisma.user.updateMany({
    where: { id: user.id, OR: [{ twoFactorLastStep: null }, { twoFactorLastStep: { lt: step } }] },
    data: { twoFactorLastStep: step },
  });
  return count === 1;
}

export async function clearSessionCookie(): Promise<void> {
  const store = await cookies();
  store.set(SESSION_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
}

export class AuthError extends Error {
  status: number;
  constructor(message: string, status = 401) {
    super(message);
    this.status = status;
  }
}

export async function requireAuth(): Promise<SessionPayload> {
  const session = await getSession();
  if (!session) {
    throw new AuthError("Authentication required", 401);
  }
  return session;
}

export async function requireSuperAdmin(): Promise<SessionPayload> {
  const session = await requireAuth();
  if (session.role !== "SUPER_ADMIN") {
    throw new AuthError("Super Admin access required", 403);
  }
  return session;
}

export async function requireVenueRole(
  allowedRoles: UserRole[]
): Promise<SessionPayload & { venueId: string }> {
  const session = await requireAuth();
  if (!session.venueId) {
    throw new AuthError("Venue workspace required", 403);
  }
  if (!allowedRoles.includes(session.role)) {
    throw new AuthError("You do not have permission for this action", 403);
  }
  return session as SessionPayload & { venueId: string };
}

export const ALL_VENUE_ROLES: UserRole[] = [
  "VENUE_OWNER",
  "VENUE_MANAGER",
  "RECEPTIONIST",
  "FINANCE_STAFF",
];
export const MANAGEMENT_ROLES: UserRole[] = ["VENUE_OWNER", "VENUE_MANAGER"];
export const BOOKING_ROLES: UserRole[] = [
  "VENUE_OWNER",
  "VENUE_MANAGER",
  "RECEPTIONIST",
];
export const FINANCE_ROLES: UserRole[] = [
  "VENUE_OWNER",
  "VENUE_MANAGER",
  "FINANCE_STAFF",
];
export const PAYMENT_RECORD_ROLES: UserRole[] = [
  "VENUE_OWNER",
  "VENUE_MANAGER",
  "FINANCE_STAFF",
  "RECEPTIONIST",
];
