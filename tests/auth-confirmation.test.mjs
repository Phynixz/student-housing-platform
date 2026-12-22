import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks, stripTypeScriptTypes } from "node:module";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { mock, test } from "node:test";

const file = (path) => pathToFileURL(resolve(path)).href;
const emptyBuildActions = `${file("src/app/login/actions.ts")}?empty-build-origin`;
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith("@/")) return nextResolve(file(`src/${specifier.slice(2)}.ts`), context);
    if (specifier === "next/navigation" || specifier === "next/headers") return nextResolve(`${specifier}.js`, context);
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url === emptyBuildActions) {
      const source = readFileSync("src/app/login/actions.ts", "utf8")
        .replaceAll("process.env.NEXT_PUBLIC_SITE_URL", '""');
      return { format: "module", source: stripTypeScriptTypes(source), shortCircuit: true };
    }
    return nextLoad(url, context);
  },
});

let settings = { mailer_autoconfirm: false };
let signupCalls = [];
let currentAccount = { user: null, profile: null };
let restCalls = [];
let restResult = [];
let restFails = false;
let sessionClears = 0;
let signupResult = { session: null, user: { id: "new-user" }, error: null };
let verifierStores = 0;
let resendCalls = [];

mock.module(file("src/lib/admin/audit.ts"), {namedExports:{accountEvent:async()=>{},observe:async()=>true}});
mock.module("next/navigation.js", {
  namedExports: { redirect: (url) => { throw new Error(`REDIRECT:${url}`); } },
});
mock.module("next/headers.js", {
  namedExports: { headers: async () => new Headers({ host: "localhost:3000" }) },
});
mock.module(file("src/lib/data/account.ts"), {
  namedExports: { getCurrentAccount: async () => currentAccount },
});
mock.module(file("src/lib/supabase/auth-server.ts"), {
  namedExports: {
    clearAuthSession: async () => { sessionClears += 1; },
    getAuthSettings: async () => settings,
    resendSignupConfirmation: async (...args) => { resendCalls.push(args); return { error: null }; },
    requestPasswordRecovery: async () => ({ error: null }),
    signInWithPassword: async () => ({ session: { user: { id: "student", user_metadata: { account_type: "student" } } }, error: null }),
    signUpWithPassword: async (...args) => { signupCalls.push(args); return signupResult; },
    storeSignupVerifier: async () => { verifierStores += 1; },
    updateCurrentUserPassword: async () => ({ error: null }),
  },
});
mock.module(file("src/lib/supabase/secret-rest.ts"), {
  namedExports: { supabaseSecretRest: async (...args) => { restCalls.push(args); return "provider"; } },
});
mock.module(file("src/lib/supabase/authenticated-rest.ts"), {
  namedExports: {
    supabaseAuthenticatedRest: async (...args) => { restCalls.push(args); if (restFails) throw new Error("private SQL path"); return restResult; },
  },
});

const { login, signup, resendConfirmation } = await import("../src/app/login/actions.ts");
const { signup: signupWithEmptyBuildOrigin } = await import(emptyBuildActions);
const { createLandlordProfile } = await import("../src/app/provider/onboarding/actions.ts");
const { confirmationDestination, safeNextPath } = await import("../src/lib/supabase/auth-shared.ts");

function signupForm(role = "student") {
  const form = new FormData();
  for (const [key, value] of Object.entries({
    fullName: "Test User", email: "student@example.com", password: "password123",
    confirmPassword: "password123", accountType: role,
  })) form.set(key, value);
  return form;
}

test("signup refuses to create an account when confirmation settings cannot be verified", async () => {
  signupCalls = [];
  for (const value of [null, {}, { mailer_autoconfirm: true }]) {
    settings = value;
    await assert.rejects(signup(signupForm()), /REDIRECT:\/signup\?/);
  }
  assert.equal(signupCalls.length, 0);
});

test("production signup requires an explicitly configured non-local HTTPS origin", async () => {
  settings = { mailer_autoconfirm: false }; signupCalls = [];
  const previousNodeEnv = process.env.NODE_ENV;
  const previousSite = process.env.NEXT_PUBLIC_SITE_URL;
  process.env.NODE_ENV = "production";
  try {
    for (const site of [undefined, "", "  ", "not a URL", "http://app.example.test", "https://localhost:3000", "https://sub.localhost", "https://127.0.0.1", "https://[::1]", "https://0.0.0.0"]) {
      if (site === undefined) delete process.env.NEXT_PUBLIC_SITE_URL;
      else process.env.NEXT_PUBLIC_SITE_URL = site;
      for (const role of ["student", "provider"]) {
        await assert.rejects(signup(signupForm(role)), /REDIRECT:\/signup\?/);
      }
    }
    assert.equal(signupCalls.length, 0);
  } finally {
    process.env.NODE_ENV = previousNodeEnv;
    if (previousSite === undefined) delete process.env.NEXT_PUBLIC_SITE_URL;
    else process.env.NEXT_PUBLIC_SITE_URL = previousSite;
  }
});

test("signup uses the configured callback and sends new students and landlords to check email", async () => {
  settings = { mailer_autoconfirm: false }; signupCalls = []; sessionClears = 0; verifierStores = 0;
  const previousNodeEnv = process.env.NODE_ENV;
  const previousSite = process.env.NEXT_PUBLIC_SITE_URL;
  process.env.NODE_ENV = "production";
  process.env.NEXT_PUBLIC_SITE_URL = "https://app.example.test";
  try {
    for (const role of ["student", "provider"]) {
      await assert.rejects(signup(signupForm(role)), /REDIRECT:\/auth\/check-email\?/);
    }
    assert.equal(signupCalls[0][3], "student");
    assert.equal(signupCalls[1][3], "provider");
    assert.equal(sessionClears, 2);
    assert.equal(verifierStores, 0);
    assert.equal(signupCalls[0].length, 5);
    assert.equal(signupCalls[1].length, 5);
    const studentCallback = new URL(signupCalls[0][4]);
    const landlordCallback = new URL(signupCalls[1][4]);
    assert.equal(studentCallback.href, "https://app.example.test/auth/confirm?next=%2Faccount");
    assert.equal(landlordCallback.href, "https://app.example.test/auth/confirm?next=%2Fprovider%2Fonboarding%3Fnext%3D%2Flist-property");
    assert.equal(studentCallback.origin, "https://app.example.test");
    assert.equal(studentCallback.pathname, "/auth/confirm");
    assert.equal(studentCallback.searchParams.get("next"), "/account");
    assert.match(landlordCallback.searchParams.get("next"), /^\/provider\/onboarding/);
  } finally {
    process.env.NODE_ENV = previousNodeEnv;
    if (previousSite === undefined) delete process.env.NEXT_PUBLIC_SITE_URL;
    else process.env.NEXT_PUBLIC_SITE_URL = previousSite;
  }
});

test("signup uses the runtime origin when the build inlined an empty origin", async () => {
  settings = { mailer_autoconfirm: false }; signupCalls = [];
  const previousNodeEnv = process.env.NODE_ENV;
  const previousSite = process.env.NEXT_PUBLIC_SITE_URL;
  process.env.NODE_ENV = "production";
  process.env.NEXT_PUBLIC_SITE_URL = "https://app.example.test";
  try {
    for (const role of ["student", "provider"]) {
      await assert.rejects(signupWithEmptyBuildOrigin(signupForm(role)), /REDIRECT:\/auth\/check-email\?/);
    }
    assert.deepEqual(signupCalls.map((call) => call[3]), ["student", "provider"]);
    for (const call of signupCalls) {
      assert.equal(new URL(call[4]).origin, "https://app.example.test");
    }
  } finally {
    process.env.NODE_ENV = previousNodeEnv;
    if (previousSite === undefined) delete process.env.NEXT_PUBLIC_SITE_URL;
    else process.env.NEXT_PUBLIC_SITE_URL = previousSite;
  }
});

test("signup uses Netlify's trusted site origin only when the configured origin is missing", async () => {
  settings = { mailer_autoconfirm: false }; signupCalls = [];
  const previous = Object.fromEntries(
    ["NODE_ENV", "NEXT_PUBLIC_SITE_URL", "SITE_ID", "URL"].map((key) => [key, process.env[key]]),
  );
  process.env.NODE_ENV = "production";
  process.env.SITE_ID = "test-netlify-site";
  process.env.URL = "https://netlify.example.test";
  delete process.env.NEXT_PUBLIC_SITE_URL;
  try {
    for (const role of ["student", "provider"]) {
      await assert.rejects(signupWithEmptyBuildOrigin(signupForm(role)), /REDIRECT:\/auth\/check-email\?/);
    }
    assert.deepEqual(signupCalls.map((call) => call[3]), ["student", "provider"]);
    assert.ok(signupCalls.every((call) => new URL(call[4]).origin === "https://netlify.example.test"));

    signupCalls = [];
    process.env.NEXT_PUBLIC_SITE_URL = "https://configured.example.test";
    await assert.rejects(signupWithEmptyBuildOrigin(signupForm()), /REDIRECT:\/auth\/check-email\?/);
    assert.equal(new URL(signupCalls[0][4]).origin, "https://configured.example.test");
    delete process.env.NEXT_PUBLIC_SITE_URL;
    signupCalls = [];
    for (const site of ["http://netlify.example.test", "https://localhost", "not a URL"]) {
      process.env.URL = site;
      await assert.rejects(signupWithEmptyBuildOrigin(signupForm()), /REDIRECT:\/signup\?/);
    }
    process.env.URL = "https://netlify.example.test";
    process.env.NEXT_PUBLIC_SITE_URL = "http://invalid.example.test";
    await assert.rejects(signupWithEmptyBuildOrigin(signupForm()), /REDIRECT:\/signup\?/);
    delete process.env.NEXT_PUBLIC_SITE_URL;
    delete process.env.SITE_ID;
    await assert.rejects(signupWithEmptyBuildOrigin(signupForm()), /REDIRECT:\/signup\?/);
    assert.equal(signupCalls.length, 0);
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});

test("resend does not require or replace a PKCE verifier", async () => {
  const previousSite = process.env.NEXT_PUBLIC_SITE_URL;
  process.env.NEXT_PUBLIC_SITE_URL = "https://app.example.test";
  resendCalls = []; verifierStores = 0;
  const form = new FormData();
  form.set("resendEmail", "student@example.com");
  form.set("next", "/account");
  try {
    await assert.rejects(resendConfirmation(form), /REDIRECT:\/auth\/check-email\?/);
    assert.deepEqual(resendCalls, [["student@example.com", "https://app.example.test/auth/confirm?next=%2Faccount"]]);
    assert.equal(verifierStores, 0);
  } finally {
    if (previousSite === undefined) delete process.env.NEXT_PUBLIC_SITE_URL;
    else process.env.NEXT_PUBLIC_SITE_URL = previousSite;
  }
});

test("confirmation template keeps the destination and places the token in the fragment", () => {
  const template = readFileSync("supabase/templates/confirmation.html", "utf8");
  const links = [...template.matchAll(/href="([^"]+)"/g)].map((match) => match[1]);
  assert.equal(links.length, 2);
  for (const link of links) {
    const url = new URL(link
      .replace("{{ .RedirectTo }}", "https://app.example.test/auth/confirm?next=%2Fprovider%2Fonboarding%3Fnext%3D%2Flist-property")
      .replace("{{ .TokenHash }}", "hash")
      .replaceAll("&amp;", "&"));
    assert.equal(url.searchParams.get("next"), "/provider/onboarding?next=/list-property");
    const fragment = new URLSearchParams(url.hash.slice(1));
    assert.equal(fragment.get("token_hash"), "hash");
    assert.equal(fragment.get("type"), "signup");
    assert.equal(url.searchParams.get("token_hash"), null);
  }
});

test("failed signup preserves the existing session and verifier", async () => {
  settings = { mailer_autoconfirm: false }; sessionClears = 0; verifierStores = 0;
  signupResult = { session: null, user: null, error: "signup failed" };
  const previousSite = process.env.NEXT_PUBLIC_SITE_URL;
  process.env.NEXT_PUBLIC_SITE_URL = "https://app.example.test";
  try {
    await assert.rejects(signup(signupForm()), /REDIRECT:\/signup\?/);
    assert.equal(sessionClears, 0);
    assert.equal(verifierStores, 0);
  } finally {
    signupResult = { session: null, user: { id: "new-user" }, error: null };
    if (previousSite === undefined) delete process.env.NEXT_PUBLIC_SITE_URL;
    else process.env.NEXT_PUBLIC_SITE_URL = previousSite;
  }
});

test("confirmation chooses a safe role-appropriate destination, including for resends", () => {
  assert.equal(confirmationDestination("student", "/explore"), "/account");
  assert.match(confirmationDestination("provider", "/account"), /^\/provider\/onboarding/);
  assert.match(confirmationDestination("provider", "/book"), /^\/provider\/onboarding/);
  assert.equal(confirmationDestination("student", "/provider"), "/account");
  assert.equal(confirmationDestination("student", "/book?room=1"), "/book?room=1");
  assert.equal(safeNextPath("/\\evil.example"), "/explore");
});

test("a confirmed landlord can create the provider profile that promotes their role", async () => {
  currentAccount = {
    user: { id: "landlord", user_metadata: { account_type: "provider" } },
    profile: { role: "student" },
  };
  restCalls = []; restResult = [];
  const form = new FormData();
  form.set("displayName", "Test Landlord");
  await assert.rejects(createLandlordProfile(form), /valid.*phone/);
  assert.equal(restCalls.length, 0);
  form.set("phone","0801 234 5678");
  await assert.rejects(createLandlordProfile(form), /REDIRECT:\/list-property/);
  assert.equal(restCalls.length, 2);
  assert.equal(restCalls[1][1].method, "POST");
  assert.equal(restCalls[1][0], "rpc/save_landlord_contact");
  assert.deepEqual(JSON.parse(restCalls[1][1].body), {p_user:"landlord",p_phone:"+2348012345678",p_onboard:true,p_name:"Test Landlord"});
});

test("a student without landlord signup intent cannot create a landlord profile through onboarding", async () => {
  currentAccount = { user: { id: "student", user_metadata: { account_type: "student" } }, profile: { role: "student" } };
  restCalls = [];
  await assert.rejects(createLandlordProfile(new FormData()), /REDIRECT:\/list-property/);
  assert.equal(restCalls.length, 0);
});

test("landlord onboarding hides database errors", async () => {
  currentAccount = { user: { id: "landlord", user_metadata: { account_type: "provider" } }, profile: { id: "landlord", role: "student" } };
  restFails = true;
  const form = new FormData(); form.set("displayName", "Landlord"); form.set("phone", "+2348012345678");
  try {
    await assert.rejects(createLandlordProfile(form), (error) => /could\+not\+complete/.test(error.message) && !/private|SQL/.test(error.message));
  } finally { restFails = false; }
});

test("sign-in rejects a missing profile without exposing database details", async () => {
  currentAccount = { user: { id: "student" }, profile: null };
  const form = new FormData(); form.set("email", "student@example.com"); form.set("password", "password123");
  sessionClears = 0;
  await assert.rejects(login(form), /REDIRECT:\/login\?error=/);
  assert.equal(sessionClears, 1);
});

test("successful sign-in goes to the dashboard when next points back to sign-in", async () => {
  const form = new FormData();
  form.set("email", "student@example.com");
  form.set("password", "password123");
  currentAccount = { user: { id: "student" }, profile: { id: "student", role: "student" } };
  try {
    for (const next of ["/login?message=Welcome", "/login/", "/admin/sign-in", "/signup"]) {
      form.set("next", next);
      await assert.rejects(login(form), /^Error: REDIRECT:\/account$/);
    }
    form.set("next", "/book?property=selected");
    await assert.rejects(login(form), /^Error: REDIRECT:\/book\?property=selected$/);
  } finally {
    currentAccount = { user: null, profile: null };
  }
});
