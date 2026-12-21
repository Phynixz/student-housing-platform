"use server";
import { accountEvent } from "@/lib/admin/audit";

import { headers } from "next/headers";
import { redirect } from "next/navigation";

import {
  emailValidationError,
  normalizeEmail,
  suggestedEmailCorrection,
} from "@/lib/auth/email-validation";
import { getCurrentAccount } from "@/lib/data/account";
import {
  clearAuthSession,
  getAuthSettings,
  resendSignupConfirmation,
  requestPasswordRecovery,
  signInWithPassword,
  signUpWithPassword,
  updateCurrentUserPassword,
} from "@/lib/supabase/auth-server";
import {
  loginDestination,
  safeLoginNextPath,
  safeNextPath,
  signupDestination,
} from "@/lib/supabase/auth-shared";

function loginRedirectUrl(
  type: "error" | "message",
  message: string,
  nextPath: string,
) {
  const params = new URLSearchParams({
    [type]: message,
    next: nextPath,
  });

  return `/login?${params.toString()}`;
}

function signupRedirectUrl(
  type: "error" | "message",
  message: string,
  nextPath: string,
  accountType?: string,
) {
  const params = new URLSearchParams({
    [type]: message,
    next: nextPath,
  });

  if (accountType === "provider" || accountType === "student") {
    params.set("accountType", accountType);
  }

  return `/signup?${params.toString()}`;
}

function checkEmailRedirectUrl(
  email: string,
  nextPath: string,
  type?: "error" | "message",
  message?: string,
  setupRequired = false,
) {
  const params = new URLSearchParams({
    email,
    next: nextPath,
  });

  if (type && message) {
    params.set(type, message);
  }

  if (setupRequired) {
    params.set("setup", "required");
  }

  return `/auth/check-email?${params.toString()}`;
}

async function requestOrigin(): Promise<string | null> {
  // Turbopack can inline public environment variables even through an alias.
  const runtimeSiteUrl: unknown = Reflect.get(process.env, "NEXT_PUBLIC_SITE_URL");
  const configuredSiteUrl = (
    typeof runtimeSiteUrl === "string"
      ? runtimeSiteUrl
      : process.env.NEXT_PUBLIC_SITE_URL
  )?.trim();
  const netlifySiteUrl =
    process.env.NODE_ENV === "production" && process.env.SITE_ID
      ? process.env.URL?.trim()
      : undefined;
  const emailSiteUrl = configuredSiteUrl || netlifySiteUrl;

  if (emailSiteUrl) {
    try {
      const siteUrl = new URL(emailSiteUrl);

      if (!["http:", "https:"].includes(siteUrl.protocol)) {
        return null;
      }

      // A production email link must point at a publicly reachable https origin.
      if (process.env.NODE_ENV === "production") {
        const host = siteUrl.hostname.toLowerCase();
        if (
          siteUrl.protocol !== "https:" ||
          host === "localhost" ||
          host.endsWith(".localhost") ||
          host.startsWith("127.") ||
          host === "[::1]" ||
          host === "0.0.0.0"
        ) {
          return null;
        }
      }

      return siteUrl.origin;
    } catch {
      return null;
    }
  }

  if (process.env.NODE_ENV === "production") {
    return null;
  }

  // Development can use the origin serving the request.
  const requestHeaders = await headers();
  const forwardedHost = requestHeaders
    .get("x-forwarded-host")
    ?.split(",")[0]
    ?.trim();
  const host =
    forwardedHost || requestHeaders.get("host")?.split(",")[0]?.trim();

  if (!host) {
    return null;
  }

  const isLocalHost =
    host.startsWith("localhost") ||
    host.startsWith("127.0.0.1") ||
    host.startsWith("[::1]");

  const forwardedProtocol = requestHeaders
    .get("x-forwarded-proto")
    ?.split(",")[0]
    ?.trim();
  const protocol = forwardedProtocol ?? (isLocalHost ? "http" : "https");

  return `${protocol}://${host}`;
}

async function authRedirectUrl(
  path: string,
  nextPath: string,
): Promise<string | null> {
  const origin = await requestOrigin();

  if (!origin) {
    return null;
  }

  const redirectUrl = new URL(path, origin);
  redirectUrl.searchParams.set("next", nextPath);

  return redirectUrl.toString();
}

async function confirmationRedirectUrl(nextPath: string) {
  return authRedirectUrl("/auth/confirm", nextPath);
}

const productionRedirectConfigurationError =
  "Account email is temporarily unavailable. Please try again later.";

function submittedEmailError(email: string) {
  const validationError = emailValidationError(email);

  if (validationError) {
    return validationError;
  }

  const suggestion = suggestedEmailCorrection(email);

  if (suggestion) {
    return `That email domain looks mistyped. Did you mean ${suggestion}?`;
  }

  return null;
}

function friendlyAuthError(
  error: string,
  context: "login" | "signup" | "resend",
) {
  const normalized = error.toLowerCase();

  if (normalized.includes("email not confirmed")) {
    return "Your email is not confirmed yet. Open the confirmation email we sent, or resend it below.";
  }

  if (
    normalized.includes("invalid login credentials") ||
    normalized.includes("invalid credentials")
  ) {
    return "Incorrect email or password.";
  }

  if (
    normalized.includes("rate limit") ||
    normalized.includes("too many requests") ||
    normalized.includes("email rate limit exceeded")
  ) {
    return "Email sending is temporarily limited because several confirmation emails were requested while testing. Your account may already exist, so do not keep creating it again. Use your confirmed account to sign in, or try Resend confirmation later.";
  }

  if (
    normalized.includes("user already registered") ||
    normalized.includes("already registered")
  ) {
    return "An account already exists with this email. Sign in instead, or resend the confirmation email if you have not verified it yet.";
  }

  if (context === "signup") {
    return "We could not create your account. Check your details and try again.";
  }

  if (context === "resend") {
    return "We could not resend the confirmation email. Try again shortly.";
  }

  return "We could not sign you in. Check your details and try again.";
}

export async function login(formData: FormData) {
  const email = normalizeEmail(formData.get("email"));
  const password = String(formData.get("password") ?? "");
  const nextPath = safeLoginNextPath(formData.get("next"));
  const emailError = submittedEmailError(email);

  if (emailError) {
    redirect(loginRedirectUrl("error", emailError, nextPath));
  }

  if (!password) {
    redirect(loginRedirectUrl("error", "Enter your password.", nextPath));
  }

  let result: Awaited<ReturnType<typeof signInWithPassword>>;
  try {
    result = await signInWithPassword(email, password);
  } catch {
    await accountEvent("login", false, undefined, email);
    console.error("Authentication sign-in request failed unexpectedly.");
    redirect(loginRedirectUrl("error", "We could not sign you in. Please try again later.", nextPath));
  }
  const { session, error } = result;

  if (error) {
    await accountEvent("login", false, undefined, email);
    redirect(
      loginRedirectUrl(
        "error",
        friendlyAuthError(error, "login"),
        nextPath,
      ),
    );
  }

  let account: Awaited<ReturnType<typeof getCurrentAccount>>;
  try {
    account = await getCurrentAccount();
  } catch {
    await accountEvent("login", false, undefined, email);
    console.error("Sign-in account lookup failed.");
    await clearAuthSession();
    redirect(loginRedirectUrl("error", "We could not sign you in. Please try again later.", nextPath));
  }
  const { profile } = account;
  if (!account.user || !profile || profile.id !== account.user.id || account.user.id !== session?.user.id) {
    await accountEvent("login", false, undefined, email);
    console.error("Sign-in profile is unavailable.");
    await clearAuthSession();
    redirect(loginRedirectUrl("error", "We could not sign you in. Please try again later.", nextPath));
  }
  if (profile?.role === "admin") {
    await clearAuthSession();
    redirect("/admin/sign-in?message=Use+the+admin+sign-in+page.");
  }

  await accountEvent("login", true, account.user.id);
  const accountType =
    session?.user.user_metadata?.account_type === "provider"
      ? "provider"
      : "student";
  redirect(
    loginDestination(nextPath, profile?.role ?? null, accountType),
  );
}

export async function signup(formData: FormData) {
  const fullName = String(formData.get("fullName") ?? "").trim();
  const email = normalizeEmail(formData.get("email"));
  const password = String(formData.get("password") ?? "");
  const confirmPassword = String(formData.get("confirmPassword") ?? "");
  const requestedNextPath = safeNextPath(formData.get("next"));
  const accountType = String(formData.get("accountType") ?? "");
  const nextPath =
    accountType === "student" || accountType === "provider"
      ? signupDestination(accountType, requestedNextPath)
      : requestedNextPath;
  const emailError = submittedEmailError(email);

  if (accountType !== "student" && accountType !== "provider") {
    redirect(
      signupRedirectUrl(
        "error",
        "Choose whether you are looking for accommodation or listing accommodation.",
        requestedNextPath,
      ),
    );
  }

  if (fullName.length < 2 || fullName.length > 100) {
    redirect(
      signupRedirectUrl(
        "error",
        "Enter your full name using 2 to 100 characters.",
        nextPath,
        accountType,
      ),
    );
  }

  if (emailError) {
    redirect(signupRedirectUrl("error", emailError, nextPath, accountType));
  }

  if (password.length < 8) {
    redirect(
      signupRedirectUrl(
        "error",
        "Use a password with at least 8 characters.",
        nextPath,
        accountType,
      ),
    );
  }

  if (password !== confirmPassword) {
    redirect(
      signupRedirectUrl(
        "error",
        "The passwords do not match.",
        nextPath,
        accountType,
      ),
    );
  }

  const authSettings = await getAuthSettings();

  if (authSettings?.disable_signup) {
    redirect(
      signupRedirectUrl(
        "error",
        "New account creation is currently disabled. Contact support if you need an account.",
        nextPath,
        accountType,
      ),
    );
  }

  if (authSettings?.mailer_autoconfirm !== false) {
    redirect(
      signupRedirectUrl(
        "error",
        authSettings?.mailer_autoconfirm
          ? "Account creation is temporarily unavailable. Please try again later."
          : "Email verification settings could not be checked. Try again later or contact the site administrator.",
        nextPath,
        accountType,
      ),
    );
  }

  const emailRedirectTo = await confirmationRedirectUrl(nextPath);

  if (!emailRedirectTo) {
    redirect(
      signupRedirectUrl(
        "error",
        productionRedirectConfigurationError,
        nextPath,
        accountType,
      ),
    );
  }

  let result: Awaited<ReturnType<typeof signUpWithPassword>>;
  try {
    result = await signUpWithPassword(fullName, email, password, accountType, emailRedirectTo);
  } catch {
    console.error("Authentication signup request failed unexpectedly.");
    redirect(signupRedirectUrl("error", "We could not create your account. Please try again later.", nextPath, accountType));
  }
  const { session, user, error } = result;

  if (error) {
    redirect(
      signupRedirectUrl(
        "error",
        error === "Account setup could not be verified. Check your email or contact support before trying again."
          ? error
          : friendlyAuthError(error, "signup"),
        nextPath,
        accountType,
      ),
    );
  }

  if (!user) {
    console.error("Authentication signup did not return a user.");
    redirect(signupRedirectUrl("error", "We could not create your account. Please try again later.", nextPath, accountType));
  }

  await clearAuthSession();

  if (session || user?.email_confirmed_at) {
    redirect(
      checkEmailRedirectUrl(
        email,
        nextPath,
        "error",
        "Account creation is temporarily unavailable. Please contact support.",
        true,
      ),
    );
  }

  redirect(
    checkEmailRedirectUrl(
      email,
      nextPath,
      "message",
      "Your account was created. Check your email for a verification link.",
    ),
  );
}

export async function resendConfirmation(formData: FormData) {
  const email = normalizeEmail(formData.get("resendEmail"));
  const nextPath = safeNextPath(formData.get("next"));
  const emailError = submittedEmailError(email);

  if (emailError) {
    redirect(loginRedirectUrl("error", emailError, nextPath));
  }

  const emailRedirectTo = await confirmationRedirectUrl(nextPath);

  if (!emailRedirectTo) {
    redirect(
      checkEmailRedirectUrl(
        email,
        nextPath,
        "error",
        productionRedirectConfigurationError,
      ),
    );
  }
  let error: string | null;
  try {
    ({ error } = await resendSignupConfirmation(email, emailRedirectTo));
  } catch {
    console.error("Confirmation resend request failed unexpectedly.");
    error = "Unable to resend the confirmation email.";
  }

  if (error) {
    redirect(
      checkEmailRedirectUrl(
        email,
        nextPath,
        "error",
        friendlyAuthError(error, "resend"),
      ),
    );
  }

  redirect(
    checkEmailRedirectUrl(
      email,
      nextPath,
      "message",
      "If an unconfirmed account exists for that address, a new confirmation email has been requested. Check your inbox and spam folder.",
    ),
  );
}

export async function requestPasswordReset(formData: FormData) {
  const email = normalizeEmail(formData.get("email"));
  const emailError = submittedEmailError(email);

  if (emailError) {
    redirect(`/auth/forgot-password?error=${encodeURIComponent(emailError)}`);
  }

  const redirectTo = await authRedirectUrl("/auth/recover", "/auth/reset-password");

  if (!redirectTo) {
    redirect(
      `/auth/forgot-password?error=${encodeURIComponent(
        productionRedirectConfigurationError,
      )}`,
    );
  }

  let recoveryFailed = false;

  try {
    const { error } = await requestPasswordRecovery(email, redirectTo);
    recoveryFailed = Boolean(error);
  } catch {
    recoveryFailed = true;
  }

  await accountEvent("password_reset_requested", !recoveryFailed, undefined, email);
  if (recoveryFailed) {
    redirect(
      "/auth/forgot-password?error=We+could+not+request+a+reset+right+now.+Try+again+shortly.",
    );
  }

  redirect(
    "/auth/forgot-password?message=If+an+account+exists+for+that+email%2C+a+password+reset+link+has+been+sent.",
  );
}

export async function resetPassword(formData: FormData) {
  const password = String(formData.get("password") ?? "");
  const confirmPassword = String(formData.get("confirmPassword") ?? "");

  if (password.length < 8) {
    redirect(
      "/auth/reset-password?error=Use+a+password+with+at+least+8+characters.",
    );
  }

  if (password !== confirmPassword) {
    redirect("/auth/reset-password?error=The+passwords+do+not+match.");
  }

  const { user } = await getCurrentAccount();

  if (!user) {
    redirect(
      "/auth/forgot-password?error=Your+reset+session+has+expired.+Request+a+new+link.",
    );
  }

  let passwordUpdateFailed = false;

  try {
    const { error } = await updateCurrentUserPassword(password);
    passwordUpdateFailed = Boolean(error);
  } catch {
    passwordUpdateFailed = true;
  }

  await accountEvent("password_reset", !passwordUpdateFailed, user.id);
  if (passwordUpdateFailed) {
    redirect(
      "/auth/reset-password?error=We+could+not+update+your+password.+Request+a+new+reset+link+and+try+again.",
    );
  }

  redirect("/account?message=Your+password+has+been+updated.");
}
