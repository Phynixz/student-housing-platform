import "server-only";

import { cookies } from "next/headers";

import {
  ACCESS_TOKEN_COOKIE,
  REFRESH_TOKEN_COOKIE,
  type AccountType,
  type SupabaseAuthSession,
  type SupabaseAuthUser,
} from "@/lib/supabase/auth-shared";
import { supabasePublicConfig } from "@/lib/supabase/config";
import { isSupabaseSecretKeyConfigured, supabaseSecretRest } from "@/lib/supabase/secret-rest";

interface AuthErrorPayload {
  code?: string;
  message?: string;
  msg?: string;
  error_description?: string;
  error?: string;
}

function authErrorMessage(payload: AuthErrorPayload, fallback: string) {
  const known: Record<string, string> = {
    invalid_credentials: "Invalid login credentials",
    email_not_confirmed: "Email not confirmed",
    user_already_exists: "User already registered",
    email_exists: "User already registered",
    over_email_send_rate_limit: "Email rate limit exceeded",
    over_request_rate_limit: "Too many requests",
  };
  const code = typeof payload.code === "string" ? payload.code : "";
  console.error("Authentication request failed.", { code: Object.hasOwn(known, code) ? code : "unexpected" });
  return Object.hasOwn(known, code) ? known[code] : fallback;
}

async function readAuthPayload(response: Response) {
  try {
    return (await response.json()) as AuthErrorPayload;
  } catch {
    return {} as AuthErrorPayload;
  }
}

function cookieOptions(maxAge: number) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge,
  };
}

interface AuthTokens {
  access_token: string;
  refresh_token: string;
  expires_in: number;
}

const SIGNUP_VERIFIER_COOKIE = "student-housing-signup-verifier";

export async function storeSignupVerifier(verifier: string) {
  const cookieStore = await cookies();
  cookieStore.set(SIGNUP_VERIFIER_COOKIE, verifier, cookieOptions(60 * 60 * 24));
}

export async function exchangeSignupCode(code: string) {
  const cookieStore = await cookies();
  const verifier = cookieStore.get(SIGNUP_VERIFIER_COOKIE)?.value;
  if (!verifier) return { user: null, error: "Open this link in the browser where you registered." };

  const response = await fetch(`${supabasePublicConfig.url}/auth/v1/token?grant_type=pkce`, {
    method: "POST",
    headers: { apikey: supabasePublicConfig.publishableKey, "Content-Type": "application/json" },
    body: JSON.stringify({ auth_code: code, code_verifier: verifier }),
    cache: "no-store",
  });
  const result = await adoptConfirmationResponse(response);
  if (result.user) cookieStore.set(SIGNUP_VERIFIER_COOKIE, "", cookieOptions(0));
  return result;
}

export async function verifySignupTokenHash(tokenHash: string) {
  const response = await fetch(`${supabasePublicConfig.url}/auth/v1/verify`, {
    method: "POST",
    headers: { apikey: supabasePublicConfig.publishableKey, "Content-Type": "application/json" },
    body: JSON.stringify({ type: "signup", token_hash: tokenHash }),
    cache: "no-store",
  });
  return adoptConfirmationResponse(response);
}

async function adoptConfirmationResponse(response: Response) {
  if (!response.ok) {
    if (response.status === 429 || response.status >= 500) {
      console.error("Supabase confirmation service failed.", { status: response.status });
      throw new Error("Confirmation service is temporarily unavailable.");
    }
    return { user: null, error: "This confirmation link is invalid, expired or already used." };
  }
  const session: Partial<SupabaseAuthSession> = await response.json();
  if (
    typeof session.access_token !== "string" || !session.access_token ||
    typeof session.refresh_token !== "string" || !session.refresh_token ||
    typeof session.expires_in !== "number" || !Number.isFinite(session.expires_in) ||
    session.expires_in <= 0 || session.expires_in > 60 * 60 * 24 * 7
  ) {
    console.error("Supabase returned an invalid confirmation session.");
    return { user: null, error: "We could not verify the confirmation session." };
  }
  return adoptAuthTokens(session.access_token, session.refresh_token, session.expires_in);
}

async function storeAuthTokens(session: AuthTokens) {
  const cookieStore = await cookies();

  cookieStore.set(
    ACCESS_TOKEN_COOKIE,
    session.access_token,
    cookieOptions(Math.max(1, Math.floor(session.expires_in) - 30)),
  );

  cookieStore.set(
    REFRESH_TOKEN_COOKIE,
    session.refresh_token,
    cookieOptions(60 * 60 * 24 * 60),
  );
}

export async function storeAuthSession(session: SupabaseAuthSession) {
  await storeAuthTokens(session);
}

export async function clearAuthSession() {
  const cookieStore = await cookies();

  cookieStore.set(ACCESS_TOKEN_COOKIE, "", cookieOptions(0));
  cookieStore.set(REFRESH_TOKEN_COOKIE, "", cookieOptions(0));
}

export async function getAccessToken() {
  const cookieStore = await cookies();
  return cookieStore.get(ACCESS_TOKEN_COOKIE)?.value ?? null;
}

export async function getCurrentUser(): Promise<SupabaseAuthUser | null> {
  const accessToken = await getAccessToken();

  if (!accessToken) {
    return null;
  }

  const response = await fetch(`${supabasePublicConfig.url}/auth/v1/user`, {
    headers: {
      apikey: supabasePublicConfig.publishableKey,
      Authorization: `Bearer ${accessToken}`,
    },
    cache: "no-store",
  });

  if (!response.ok) {
    return null;
  }

  const user = (await response.json()) as SupabaseAuthUser;

  return user.email_confirmed_at ? user : null;
}

export async function adoptAuthTokens(
  accessToken: string,
  refreshToken: string,
  expiresIn: number,
) {
  const response = await fetch(`${supabasePublicConfig.url}/auth/v1/user`, {
    headers: {
      apikey: supabasePublicConfig.publishableKey,
      Authorization: `Bearer ${accessToken}`,
    },
    cache: "no-store",
  });

  if (!response.ok) {
    console.error("Authentication session verification failed.", { status: response.status });
    return {
      user: null,
      error: "We could not verify the confirmation session.",
    };
  }

  const user = (await response.json()) as SupabaseAuthUser;

  if (!user.email_confirmed_at) {
    return {
      user: null,
      error: "Your email address has not been confirmed.",
    };
  }

  await storeAuthTokens({
    access_token: accessToken,
    refresh_token: refreshToken,
    expires_in: expiresIn,
  });

  return { user, error: null };
}

interface SupabaseAuthSettings {
  disable_signup?: boolean;
  mailer_autoconfirm?: boolean;
}

/**
 * Reads the public auth settings for the project. The signup flow uses this to
 * refuse to create accounts when email confirmation is disabled, because those
 * accounts are marked verified immediately and can sign in without ever
 * opening a confirmation message.
 */
export async function getAuthSettings(): Promise<SupabaseAuthSettings | null> {
  try {
    const response = await fetch(`${supabasePublicConfig.url}/auth/v1/settings`, {
      headers: {
        apikey: supabasePublicConfig.publishableKey,
      },
      cache: "no-store",
    });

    if (!response.ok) {
      console.error("Could not read Supabase Auth settings.", { status: response.status });
      return null;
    }

    return (await response.json()) as SupabaseAuthSettings;
  } catch {
    console.error("Could not read Supabase Auth settings.");
    return null;
  }
}

export async function signInWithPassword(email: string, password: string) {
  const response = await fetch(
    `${supabasePublicConfig.url}/auth/v1/token?grant_type=password`,
    {
      method: "POST",
      headers: {
        apikey: supabasePublicConfig.publishableKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ email, password }),
      cache: "no-store",
    },
  );

  const payload = (await response.json()) as
    | SupabaseAuthSession
    | AuthErrorPayload;

  if (!response.ok) {
    console.error("Authentication sign-in failed.", { status: response.status });
    return {
      session: null,
      error: authErrorMessage(payload as AuthErrorPayload, "Unable to sign in."),
    };
  }

  const session = payload as SupabaseAuthSession;

  if (!session.user.email_confirmed_at) {
    return {
      session: null,
      error: "Email not confirmed",
    };
  }

  await storeAuthSession(session);

  return { session, error: null };
}

export async function signUpWithPassword(
  fullName: string,
  email: string,
  password: string,
  accountType: AccountType,
  emailRedirectTo?: string,
) {
  if (!isSupabaseSecretKeyConfigured()) {
    console.error("Signup profile verification is unavailable: server configuration missing.");
    return { session: null, user: null, error: "Unable to create your account." };
  }
  const signupUrl = new URL(`${supabasePublicConfig.url}/auth/v1/signup`);

  if (emailRedirectTo) {
    signupUrl.searchParams.set("redirect_to", emailRedirectTo);
  }

  const response = await fetch(signupUrl, {
    method: "POST",
    headers: {
      apikey: supabasePublicConfig.publishableKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      email,
      password,
      data: {
        full_name: fullName,
        account_type: accountType,
      },
    }),
    cache: "no-store",
  });

  const payload = (await response.json()) as
    | Partial<SupabaseAuthSession>
    | AuthErrorPayload;

  if (!response.ok) {
    console.error("Authentication signup failed.", { status: response.status });
    return {
      session: null,
      user: null,
      error: authErrorMessage(
        payload as AuthErrorPayload,
        "Unable to create your account.",
      ),
    };
  }

  const possibleSession = payload as Partial<SupabaseAuthSession>;

  if (
    possibleSession.access_token &&
    possibleSession.refresh_token &&
    possibleSession.expires_in &&
    possibleSession.user
  ) {
    const session = possibleSession as SupabaseAuthSession;
    return { session, user: session.user, error: null };
  }

  const user =
    "user" in payload
      ? ((payload as { user?: SupabaseAuthUser }).user ?? null)
      : ("id" in payload && typeof payload.id === "string" ? payload as SupabaseAuthUser : null);

  if (!user?.id) {
    console.error("Signup returned no user.");
    return { session: null, user: null, error: "Unable to create your account." };
  }
  if ("identities" in user && Array.isArray(user.identities) && user.identities.length === 0) {
    return { session: null, user: null, error: "User already registered" };
  }
  try {
    const profiles = await supabaseSecretRest<Array<{ id: string; role: string }>>(
      `profiles?id=eq.${encodeURIComponent(user.id)}&select=id,role&limit=1`,
    );
    if (profiles.length !== 1 || profiles[0].id !== user.id || profiles[0].role !== "student") {
      console.error("Signup profile verification failed: missing or unexpected profile.");
      return { session: null, user: null, error: "Account setup could not be verified. Check your email or contact support before trying again." };
    }
  } catch {
    console.error("Signup profile verification failed: database unavailable.");
    return { session: null, user: null, error: "Account setup could not be verified. Check your email or contact support before trying again." };
  }
  return { session: null, user, error: null };
}

export async function resendSignupConfirmation(
  email: string,
  emailRedirectTo?: string,
) {
  const resendUrl = new URL(`${supabasePublicConfig.url}/auth/v1/resend`);
  if (emailRedirectTo) {
    resendUrl.searchParams.set("redirect_to", emailRedirectTo);
  }
  const response = await fetch(resendUrl, {
    method: "POST",
    headers: {
      apikey: supabasePublicConfig.publishableKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      type: "signup",
      email,
    }),
    cache: "no-store",
  });

  if (!response.ok) {
    const payload = await readAuthPayload(response);

    return {
      error: authErrorMessage(
        payload,
        "Unable to resend the confirmation email.",
      ),
    };
  }

  return { error: null };
}

export async function requestPasswordRecovery(
  email: string,
  emailRedirectTo?: string,
) {
  const recoveryUrl = new URL(`${supabasePublicConfig.url}/auth/v1/recover`);

  if (emailRedirectTo) {
    recoveryUrl.searchParams.set("redirect_to", emailRedirectTo);
  }

  const response = await fetch(recoveryUrl, {
    method: "POST",
    headers: {
      apikey: supabasePublicConfig.publishableKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ email }),
    cache: "no-store",
  });

  if (!response.ok) {
    const payload = await readAuthPayload(response);

    return {
      error: authErrorMessage(payload, "Unable to request a password reset."),
    };
  }

  return { error: null };
}

export async function updateCurrentUserPassword(password: string) {
  const accessToken = await getAccessToken();

  if (!accessToken) {
    return { error: "Your password reset session has expired." };
  }

  const response = await fetch(`${supabasePublicConfig.url}/auth/v1/user`, {
    method: "PUT",
    headers: {
      apikey: supabasePublicConfig.publishableKey,
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ password }),
    cache: "no-store",
  });

  if (!response.ok) {
    const payload = await readAuthPayload(response);

    return {
      error: authErrorMessage(payload, "Unable to update your password."),
    };
  }

  return { error: null };
}

export async function signOutCurrentUser() {
  const accessToken = await getAccessToken();

  try {
    if (accessToken) await fetch(`${supabasePublicConfig.url}/auth/v1/logout`, {
      method: "POST",
      headers: {
        apikey: supabasePublicConfig.publishableKey,
        Authorization: `Bearer ${accessToken}`,
      },
      cache: "no-store",
    });
  } catch {
    console.error("Authentication sign-out request failed.");
  } finally {
    await clearAuthSession();
  }
}
