import bcrypt from "bcryptjs";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";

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
}

const SESSION_COOKIE = "vf_session";

function getJwtSecret(): Uint8Array {
  const secret = process.env.JWT_SECRET || "venueflow-bevelum-it-mvp-secret-key-2026";
  return new TextEncoder().encode(secret);
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export async function signSessionToken(payload: SessionPayload): Promise<string> {
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(getJwtSecret());
}

export async function verifySessionToken(token: string): Promise<SessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getJwtSecret());
    if (!payload.userId || !payload.role) return null;
    return {
      userId: String(payload.userId),
      name: String(payload.name || ""),
      email: payload.email ? String(payload.email) : null,
      phone: String(payload.phone || ""),
      role: payload.role as UserRole,
      venueId: payload.venueId ? String(payload.venueId) : null,
      venueSlug: payload.venueSlug ? String(payload.venueSlug) : null,
      venueName: payload.venueName ? String(payload.venueName) : null,
    };
  } catch {
    return null;
  }
}

export async function getSession(): Promise<SessionPayload | null> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  return verifySessionToken(token);
}

export async function setSessionCookie(payload: SessionPayload): Promise<string> {
  const token = await signSessionToken(payload);
  const store = await cookies();
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
  return token;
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
