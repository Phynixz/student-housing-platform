import { createHash } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";

import { ACCESS_TOKEN_COOKIE, REFRESH_TOKEN_COOKIE } from "@/lib/supabase/auth-shared";
import { supabasePublicConfig } from "@/lib/supabase/config";

type RefreshResult = { status: number; body: unknown };
const pendingRefreshes = new Map<string, Promise<RefreshResult>>();

async function refreshSession(refreshToken: string): Promise<RefreshResult> {
  const key = createHash("sha256").update(refreshToken).digest("hex");
  const pending = pendingRefreshes.get(key);
  if (pending) return pending;
  const operation = (async () => {
    const response = await fetch(`${supabasePublicConfig.url}/auth/v1/token?grant_type=refresh_token`, {
      method: "POST",
      headers: { apikey: supabasePublicConfig.publishableKey, "Content-Type": "application/json" },
      body: JSON.stringify({ refresh_token: refreshToken }),
      cache: "no-store",
    });
    return { status: response.status, body: response.ok ? await response.json() as unknown : null };
  })();
  pendingRefreshes.set(key, operation);
  try {
    return await operation;
  } finally {
    pendingRefreshes.delete(key);
  }
}

export async function proxy(request: NextRequest) {
  const accessToken = request.cookies.get(ACCESS_TOKEN_COOKIE)?.value;
  const refreshToken = request.cookies.get(REFRESH_TOKEN_COOKIE)?.value;
  if (accessToken || !refreshToken) return NextResponse.next();

  let gateway: RefreshResult;
  try {
    gateway = await refreshSession(refreshToken);
  } catch (error) {
    console.error("Supabase session refresh is unavailable.", error);
    return new NextResponse("Session service is temporarily unavailable. Please try again.", {
      status: 503,
      headers: { "Cache-Control": "private, no-store" },
    });
  }

  if (gateway.status < 200 || gateway.status >= 300) {
    if (gateway.status >= 500 || gateway.status === 429) {
      console.error("Supabase session refresh failed.", { status: gateway.status });
      return new NextResponse("Session service is temporarily unavailable. Please try again.", {
        status: 503,
        headers: { "Cache-Control": "private, no-store" },
      });
    }
    console.error("Supabase rejected session refresh.", { status: gateway.status });
    return NextResponse.next();
  }

  const session = gateway.body;
  if (
    !session || typeof session !== "object" ||
    !("access_token" in session) || typeof session.access_token !== "string" || !session.access_token ||
    !("refresh_token" in session) || typeof session.refresh_token !== "string" || !session.refresh_token ||
    !("expires_in" in session) || typeof session.expires_in !== "number" ||
    !Number.isFinite(session.expires_in) || session.expires_in <= 0 ||
    !("user" in session) || !session.user || typeof session.user !== "object" ||
    !("email_confirmed_at" in session.user) || !session.user.email_confirmed_at
  ) {
    console.error("Supabase returned an invalid refreshed session.");
    return new NextResponse("Session service returned an invalid response.", {
      status: 503,
      headers: { "Cache-Control": "private, no-store" },
    });
  }

  request.cookies.set(ACCESS_TOKEN_COOKIE, session.access_token);
  request.cookies.set(REFRESH_TOKEN_COOKIE, session.refresh_token);
  const response = NextResponse.next({ request: { headers: request.headers } });
  const options = { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax" as const, path: "/" };
  response.cookies.set(ACCESS_TOKEN_COOKIE, session.access_token, { ...options, maxAge: Math.max(1, Math.floor(session.expires_in) - 30) });
  response.cookies.set(REFRESH_TOKEN_COOKIE, session.refresh_token, { ...options, maxAge: 60 * 60 * 24 * 60 });
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|auth/|signup|login).*)"],
};
