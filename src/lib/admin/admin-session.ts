import { isStaffRole, type StaffRole } from "./permissions";
import "server-only";

import { cache } from "react";
import { supabaseSecretRest } from "@/lib/supabase/secret-rest";
import { createHmac, timingSafeEqual, randomBytes, scrypt } from "node:crypto";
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

type Account = {
  id: string;
  email: string;
  role: StaffRole;
  status: "active" | "disabled";
  password_hash: string;
  must_reset: boolean;
  session_version: string;
};

function derive(password: string, salt: string) {
  return new Promise<Buffer>((resolve, reject) =>
    scrypt(password, salt, 64, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 }, (err, key) =>
      err ? reject(err) : resolve(key),
    ),
  );
}

export async function hashStaffPassword(password: string, salt = randomBytes(16).toString("hex")) {
  return salt + ":" + (await derive(password, salt)).toString("hex");
}

function constantTimeEqual(left: string, right: string) {
  const a = Buffer.from(left),
    b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a, b);
}

async function findAccount(email: string) {
  if (!/^[!-~]+@[!-~]+$/.test(email) || email.length > 254) return null;
  return (
    (
      await supabaseSecretRest<Account[]>(
        "agency_staff?select=id,email,role,status,password_hash,must_reset,session_version&email=eq." +
          encodeURIComponent(email) +
          "&limit=1",
      )
    )[0] ?? null
  );
}

// Only an empty staff directory can be bootstrapped from environment credentials.
async function bootstrap(configured: Staff[]) {
  const existing = await supabaseSecretRest<{ email: string }[]>("agency_staff?select=email");
  if (existing.length) return;
  const rows = [];
  for (const staff of configured) {
    rows.push({
      email: staff.email,
      full_name: staff.email.split("@")[0].slice(0, 120),
      role: staff.role,
      password_hash: await hashStaffPassword(staff.password),
      must_reset: false,
    });
  }
  if (rows.length)
    await supabaseSecretRest("agency_staff?on_conflict=email", {
      method: "POST",
      prefer: "resolution=ignore-duplicates,return=minimal",
      headers: { "x-agency-actor": "bootstrap" },
      body: JSON.stringify(rows),
    });
}

export async function supportStaff() {
  const staff = await supabaseSecretRest<{ email: string }[]>(
    "agency_staff?select=email&status=eq.active&must_reset=is.false&role=neq.finance&order=email",
  );
  return staff.map((person) => person.email);
}

export async function verifyAdminCredentials(input: string, password: string, onSuspended?: () => void) {
  const email = normalizeEmail(input);
  if (!password || password.length > 1024 || email.length > 254) return null;
  let account = await findAccount(email);
  if (!account) {
    const configured = accounts();
    if (configured.some((person) => person.email === email && constantTimeEqual(password, person.password))) {
      await bootstrap(configured);
      account = await findAccount(email);
    }
  }
  const hash = await hashStaffPassword(password, account?.password_hash.split(":")[0]);
  if (account?.status === "disabled") onSuspended?.();
  return account?.status === "active" &&
    account.email === email &&
    constantTimeEqual(hash, account.password_hash)
    ? account
    : null;
}

export async function completeStaffSetup(account: Account, password: string) {
  if (!account.must_reset) return false;
  const rows = await supabaseSecretRest<{ id: string }[]>(
    "agency_staff?select=id&must_reset=is.true&status=eq.active&session_version=eq." +
      account.session_version,
    {
      method: "PATCH",
      headers: await (await import("@/lib/admin/audit")).auditHeaders(account.email),
      prefer: "return=representation",
      body: JSON.stringify({ password_hash: await hashStaffPassword(password), must_reset: false }),
    },
  );
  return rows.length === 1;
}

function sessionSignature(account: Account, expiresAt: number) {
  const key = process.env.SUPABASE_SECRET_KEY?.trim();
  if (!key) throw new Error("Session signing unavailable");
  return createHmac("sha256", key)
    .update(["admin-session:v3", account.email, account.role, account.session_version, expiresAt].join(":"))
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

export async function createAdminSession(account: Account) {
  if (account.must_reset || account.status !== "active") throw new Error("Setup required.");
  const expiresAt = Math.floor(Date.now() / 1000) + ADMIN_SESSION_MAX_AGE;
  const signature = sessionSignature(account, expiresAt);
  (await cookies()).set(
    ADMIN_SESSION_COOKIE,
    Buffer.from(account.email).toString("base64url") + "." + expiresAt + "." + signature,
    cookieOptions(ADMIN_SESSION_MAX_AGE),
  );
  return account.role;
}

export async function clearAdminSession() {
  const cookieStore = await cookies();
  cookieStore.set(ADMIN_SESSION_COOKIE, "", cookieOptions(0));
}

export const getAdminSession = cache(async function getAdminSession() {
  const token = (await cookies()).get(ADMIN_SESSION_COOKIE)?.value;
  const [identity, expiry, signature, extra] = token?.split(".") ?? [];
  if (!identity || !signature || extra !== undefined || !/^\d+$/.test(expiry)) return null;
  await connection();
  const expiresAt = Number(expiry);
  const now = Math.floor(Date.now() / 1000);
  if (expiresAt <= now || expiresAt > now + ADMIN_SESSION_MAX_AGE) return null;
  const email = Buffer.from(identity, "base64url").toString();
  const account = await findAccount(email);
  if (!account || account.email !== email || account.must_reset || account.status !== "active") return null;
  return constantTimeEqual(signature, sessionSignature(account, expiresAt))
    ? { id: account.id, email: account.email, role: account.role }
    : null;
});
