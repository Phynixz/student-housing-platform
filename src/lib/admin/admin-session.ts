import { isStaffRole, type StaffRole } from "./permissions";
import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { connection } from "next/server";

import { normalizeEmail } from "@/lib/auth/email-validation";

const ADMIN_SESSION_COOKIE = "student-housing-admin-session";
const ADMIN_SESSION_MAX_AGE = 60 * 60 * 8;

type Staff = { email: string; password: string; role: StaffRole };

function accounts(): Staff[] {
  const email = normalizeEmail(process.env.ADMIN_LOGIN_EMAIL);
  const password = process.env.ADMIN_LOGIN_PASSWORD;
  const staff: Staff[] = email && password ? [{ email, password, role: "owner" }] : [];
  const raw = process.env.ADMIN_STAFF_JSON;
  if (!raw) return staff;
  let entries: unknown;
  try {
    entries = JSON.parse(raw);
  } catch {
    throw new Error("Invalid staff configuration.");
  }
  if (!Array.isArray(entries)) throw new Error("Invalid staff configuration.");
  for (const entry of entries) {
    const address = normalizeEmail(entry?.email);
    if (
      !/^[!-~]+@[!-~]+$/.test(address) ||
      !isStaffRole(entry.role) ||
      typeof entry.password !== "string" ||
      entry.password.length < 16 ||
      staff.some((account) => account.email === address || account.password === entry.password)
    ) {
      throw new Error("Invalid or duplicate staff configuration.");
    }
    staff.push({ email: address, password: entry.password, role: entry.role });
  }
  return staff;
}

export function supportStaff() {
  return accounts()
    .filter((person) => person.role !== "finance")
    .map((person) => person.email);
}

function constantTimeEqual(left: string, right: string) {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);

  return (
    leftBuffer.length === rightBuffer.length &&
    timingSafeEqual(leftBuffer, rightBuffer)
  );
}

function sessionSignature(email: string, expiresAt: number, password: string) {
  return createHmac("sha256", password)
    .update(`admin-session:v2:${email}:${expiresAt}`)
    .digest("base64url");
}

function cookieOptions(maxAge: number) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict" as const,
    path: "/admin",
    maxAge,
  };
}

export function verifyAdminCredentials(email: string, password: string) {
  const configured = accounts().find((person) => person.email === normalizeEmail(email));

  return Boolean(
    configured &&
      constantTimeEqual(normalizeEmail(email), configured.email) &&
      constantTimeEqual(password, configured.password),
  );
}

export async function createAdminSession(email: string) {
  const configured = accounts().find((person) => person.email === normalizeEmail(email));

  if (!configured) {
    throw new Error("Admin sign-in credentials are not configured.");
  }

  const expiresAt = Math.floor(Date.now() / 1000) + ADMIN_SESSION_MAX_AGE;
  const signature = sessionSignature(
    configured.role + ":" + configured.email,
    expiresAt,
    configured.password,
  );
  const cookieStore = await cookies();

  cookieStore.set(
    ADMIN_SESSION_COOKIE,
    `${Buffer.from(email.trim().toLowerCase()).toString("base64url")}.${expiresAt}.${signature}`,
    cookieOptions(ADMIN_SESSION_MAX_AGE),
  );
  return configured.role;
}

export async function clearAdminSession() {
  const cookieStore = await cookies();
  cookieStore.set(ADMIN_SESSION_COOKIE, "", cookieOptions(0));
}

export async function getAdminSession() {
  const cookieStore = await cookies();
  const token = cookieStore.get(ADMIN_SESSION_COOKIE)?.value;
  const [identity, expiresAtText, signature] = token?.split(".") ?? [];

  const configured = accounts().find(
    (person) => Buffer.from(person.email).toString("base64url") === identity,
  );
  if (!configured || !expiresAtText || !signature || !/^\d+$/.test(expiresAtText)) {
    return null;
  }

  await connection();
  const expiresAt = Number(expiresAtText);
  const now = Math.floor(Date.now() / 1000);

  if (expiresAt <= now || expiresAt > now + ADMIN_SESSION_MAX_AGE) {
    return null;
  }

  const expected = sessionSignature(configured.role + ":" + configured.email, expiresAt, configured.password);

  return constantTimeEqual(signature, expected) ? { email: configured.email, role: configured.role } : null;
}
