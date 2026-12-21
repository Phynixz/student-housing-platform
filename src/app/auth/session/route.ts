import { accountEvent } from "@/lib/admin/audit";
import { NextResponse } from "next/server";

import { getCurrentAccount } from "@/lib/data/account";
import { adoptAuthTokens, clearAuthSession, exchangeSignupCode, verifySignupTokenHash } from "@/lib/supabase/auth-server";

interface SessionRequestBody {
  accessToken?: unknown;
  refreshToken?: unknown;
  expiresIn?: unknown;
  flow?: unknown;
  code?: unknown;
  tokenHash?: unknown;
  type?: unknown;
}

export async function POST(request: Request) {
  let payload: SessionRequestBody;

  try {
    payload = (await request.json()) as SessionRequestBody;
  } catch {
    return NextResponse.json(
      { error: "Invalid confirmation payload." },
      { status: 400 },
    );
  }

  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return NextResponse.json({ error: "Invalid confirmation payload." }, { status: 400 });
  }

  const { accessToken, refreshToken, expiresIn } = payload;

  let result: Awaited<ReturnType<typeof adoptAuthTokens>>;
  try {
    if (payload.flow === "confirmation" && payload.tokenHash !== undefined) {
      if (typeof payload.tokenHash !== "string" || payload.tokenHash.length === 0 || payload.tokenHash.length > 2048 || payload.type !== "signup") {
        return NextResponse.json({ error: "Invalid confirmation token." }, { status: 400 });
      }
      result = await verifySignupTokenHash(payload.tokenHash);
    } else if (payload.flow === "confirmation" && typeof payload.code === "string" && payload.code.length > 0 && payload.code.length <= 2048) {
      result = await exchangeSignupCode(payload.code);
    } else {
      if (
        typeof accessToken !== "string" ||
        typeof refreshToken !== "string" ||
        typeof expiresIn !== "number" ||
        !Number.isFinite(expiresIn) ||
        expiresIn <= 0 ||
        expiresIn > 60 * 60 * 24 * 7
      ) {
        return NextResponse.json({ error: "Invalid confirmation session." }, { status: 400 });
      }
      result = await adoptAuthTokens(accessToken, refreshToken, Math.floor(expiresIn));
    }
  } catch {
    await accountEvent("confirmation_service", false);
    console.error("Could not reach the confirmation service.");
    return NextResponse.json({ error: "Confirmation is temporarily unavailable." }, { status: 503 });
  }
  const { user, error } = result;

  if (error || !user) {
    await accountEvent(payload.flow === "confirmation" ? "confirmation_session" : "recovery_session", false);
    return NextResponse.json({ error: "This confirmation link could not be verified." }, { status: 401 });
  }

  await accountEvent(payload.flow === "confirmation" ? "confirmation_session" : "recovery_session", true, user.id);
  if (payload.flow !== "confirmation") {
    return NextResponse.json({
      ok: true,
      accountType: user.user_metadata?.account_type === "provider" ? "provider" : "student",
    });
  }

  let account: Awaited<ReturnType<typeof getCurrentAccount>>;
  try {
    account = await getCurrentAccount();
  } catch {
    console.error("Could not load the confirmed account.");
    await clearAuthSession();
    return NextResponse.json({ error: "Could not load your account." }, { status: 503 });
  }

  if (account.user?.id !== user.id || account.profile?.id !== user.id) {
    console.error("Confirmed account profile is unavailable.");
    await clearAuthSession();
    return NextResponse.json({ error: "Could not load your account." }, { status: 503 });
  }

  return NextResponse.json({
    ok: true,
    accountType:
      account.profile.role === "provider" ||
      user.user_metadata?.account_type === "provider"
        ? "provider"
        : "student",
  });
}
