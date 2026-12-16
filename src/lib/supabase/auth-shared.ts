export const ACCESS_TOKEN_COOKIE = "student-housing-access-token";
export const REFRESH_TOKEN_COOKIE = "student-housing-refresh-token";

export type AccountType = "student" | "provider";

export interface SupabaseAuthUser {
  id: string;
  email?: string;
  email_confirmed_at?: string | null;
  user_metadata?: {
    full_name?: string;
    account_type?: AccountType;
    [key: string]: unknown;
  };
}

export interface SupabaseAuthSession {
  access_token: string;
  refresh_token: string;
  expires_in: number;
  token_type: string;
  user: SupabaseAuthUser;
}

export function canStartProviderOnboarding(
  user: SupabaseAuthUser,
  role: "student" | "provider" | "admin" | null | undefined,
) {
  return role === "provider" ||
    (role === "student" && user.user_metadata?.account_type === "provider");
}

export function safeNextPath(value: FormDataEntryValue | string | null | undefined) {
  if (typeof value !== "string") {
    return "/explore";
  }

  if (!value.startsWith("/") || value.startsWith("//") || /[\\\u0000-\u001f\u007f]/.test(value)) {
    return "/explore";
  }

  return value;
}

function returnPathname(path: string) {
  const pathname = new URL(path, "https://workspace.invalid").pathname;
  try {
    return decodeURIComponent(pathname).replace(/\/+$/, "") || "/";
  } catch {
    return pathname;
  }
}

export function safeLoginNextPath(value: FormDataEntryValue | string | null | undefined) {
  const path = safeNextPath(value);
  const pathname = returnPathname(path).toLowerCase();
  return ["/login", "/signup", "/admin/sign-in"].includes(pathname) ? "/explore" : path;
}

function isProviderPath(path: string) {
  return path === "/list-property" ||
    path.startsWith("/list-property/") ||
    path === "/provider" ||
    path.startsWith("/provider/");
}

export function signupDestination(
  accountType: AccountType,
  requestedPath: string,
) {
  if (accountType === "student") {
    if (isProviderPath(requestedPath)) {
      return "/account";
    }

    return requestedPath === "/explore" ? "/account" : requestedPath;
  }

  if (requestedPath.startsWith("/provider/onboarding")) {
    return requestedPath;
  }

  if (isProviderPath(requestedPath)) {
    return `/provider/onboarding?next=${encodeURIComponent(requestedPath)}`;
  }

  if (requestedPath === "/explore" || requestedPath === "/account") {
    return "/provider/onboarding?next=/list-property";
  }

  return requestedPath;
}

export function loginDestination(next: FormDataEntryValue | string | null | undefined, role: "student" | "provider" | "admin" | null, accountType: AccountType) {
  const path = safeLoginNextPath(next);
  if (role === "admin") return "/admin/sign-in";
  if (role === "provider") return path === "/explore" || path === "/account" ? "/list-property" : path;
  if (accountType === "provider") return signupDestination(accountType, path);
  if (isProviderPath(returnPathname(path)) || path === "/explore") return "/account";
  return path;
}

export function confirmationDestination(accountType: AccountType, requestedNext: string | null) {
  const path = safeNextPath(requestedNext);
  const pathname = path.split("?")[0];
  const isProviderPath = pathname === "/provider" || pathname.startsWith("/provider/") ||
    pathname === "/list-property" || pathname.startsWith("/list-property/");

  if (accountType === "provider" && !isProviderPath) {
    return "/provider/onboarding?next=/list-property";
  }
  if (accountType === "student" && (path === "/explore" || isProviderPath)) {
    return "/account";
  }
  return path;
}

export function safeAdminNextPath(
  value: FormDataEntryValue | string | null | undefined,
) {
  const path = safeNextPath(value);

  const pathname = new URL(path, "https://workspace.invalid").pathname.replace(/\/$/, "");

  if (pathname !== "/admin" && !pathname.startsWith("/admin/")) return "/admin";
  if (returnPathname(path).toLowerCase() === "/admin/sign-in") return "/admin";

  return path;
}
