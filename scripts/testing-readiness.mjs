// Run from the repository root with Node 24. Network access is opt-in.
import { createHmac, randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { parseArgs, parseEnv } from "node:util";

export function migrationPlan(files, applied) {
  const sorted = files.filter(f => f.endsWith(".sql")).sort();
  const ids = sorted.map(f => /^(\d{12}|\d{14})_.+\.sql$/.exec(f)?.[1]);
  if (!sorted.length || ids.includes(undefined) || new Set(ids).size !== ids.length)
    throw Error("Invalid or duplicate migration version");
  if (!Array.isArray(applied) || applied.some((row, i) => !row?.version || ids[i] !== row.version))
    throw Error("Migration history diverges from this checkout");
  return sorted.slice(applied.length);
}

export function testOnly(env) {
  return env.EXACT_ROOM_PAYMENT_MODE === "test" &&
    env.EXACT_ROOM_PAYMENTS_ENABLED === "true" &&
    [env.EXACT_ROOM_LIVE_PAYMENTS_ENABLED, env.EXACT_ROOM_FINANCIAL_TERMS_APPROVED]
      .every(value => !value || value === "false") &&
    !env.PAYSTACK_LIVE_SECRET_KEY && !env.PAYSTACK_LIVE_WEBHOOK_SIGNING_SECRET &&
    !env.PAYSTACK_SECRET_KEY && /^sk_test_[A-Za-z0-9]+$/.test(env.PAYSTACK_TEST_SECRET_KEY ?? "");
}

export function eligible(account) {
  return account?.domain === "test" && account.currency === "NGN" &&
    account.active === true && account.is_verified === true &&
    /^ACCT_[A-Za-z0-9]+$/.test(account.subaccount_code ?? "");
}

export function targetMatches(env, ref) {
  return /^[a-z0-9]{20}$/.test(ref) &&
    env.NEXT_PUBLIC_SUPABASE_URL === "https://" + ref + ".supabase.co" &&
    /^sb_publishable_\S+$/.test(env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "") &&
    /^sb_secret_\S+$/.test(env.SUPABASE_SECRET_KEY ?? "");
}

const read = file => readFileSync(file, "utf8");
function report(ok, label) {
  console.log(ok ? "PASS" : "BLOCKED", label);
  if (!ok) process.exitCode = 1;
}
async function section(label, action) {
  try { return await action(); }
  catch { report(false, label + " unavailable or unexpected response"); }
}
const request = (url, options) => fetch(url, {
  ...options, redirect: "manual", signal: AbortSignal.timeout(15000),
});
async function json(url, headers) {
  const response = await request(url, { headers });
  if (!response.ok) throw Error("Service unavailable");
  return response.json();
}

function query(ref, sql) {
  const result = spawnSync(process.execPath, [
    "node_modules/supabase/dist/supabase.js", "db", "query", "--read-only",
    "--remote=" + ref, "--output-format", "json", sql,
  ], { encoding: "utf8", timeout: 45000, windowsHide: true });
  // CLI diagnostics can include connection information. Never forward them.
  if (result.status !== 0) throw Error("Database query failed");
  const payload = JSON.parse(result.stdout);
  return Array.isArray(payload) ? payload : payload.rows;
}

async function supabase(env, ref, files) {
  const base = env.NEXT_PUBLIC_SUPABASE_URL;
  const server = { apikey: env.SUPABASE_SECRET_KEY };
  const client = { apikey: env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY };
  await section("Supabase Auth", async () => {
    const settings = await json(base + "/auth/v1/settings", client);
    report(settings.external?.email && settings.disable_signup === false &&
      settings.mailer_autoconfirm === false, "Email signup and confirmation");
  });
  await section("Storage", async () => {
    const buckets = await json(base + "/storage/v1/bucket", server);
    const photos = ["image/jpeg", "image/png", "image/webp"];
    for (const [name, limit, types] of [
      ["application_documents", 900000, ["application/pdf", ...photos]],
      ["agency-publications", 900000, ["application/pdf"]],
      ["property-images", 4194304, photos],
      ["property-detail-staging", 4194304, photos],
    ]) {
      const bucket = buckets.find(b => b.id === name);
      report(bucket?.public === false && bucket.file_size_limit === limit &&
        bucket.allowed_mime_types?.length === types.length &&
        types.every(t => bucket.allowed_mime_types.includes(t)), name + " private, size and MIME limits");
    }
  });
  await section("PostgREST access", async () => {
    const url = base + "/rest/v1/agency_staff?select=id&limit=0";
    const denied = await request(url, { headers: client });
    report([401,403].includes(denied.status) && (await denied.json()).code === "42501" &&
      Array.isArray(await json(url, server)), "Staff directory denies anonymous reads and accepts server key");
  });
  const migrated = await section("Remote migration prefix and database checks", async () => {
    const pending = migrationPlan(files, query(ref, "select version from supabase_migrations.schema_migrations order by version"));
    report(!pending.length, pending.length + " pending migrations");
    for (const name of pending) console.log(" ", name);
    const rows = query(ref, read("scripts/testing-catalog.sql").replace(/^--.*$/gm, "").trim());
    if (!rows.length) throw Error("No catalog results");
    for (const row of rows) report(row.ok === true, row.check_name);
    return !pending.length;
  });
  if (!migrated) {
    report(false, "Mapping check requires matching migrated schema");
    return;
  }
  return section("Provider mappings after migration 202612210004", async () => {
    const rows = await json(base + "/rest/v1/provider_payment_accounts?select=subaccount_code,checkout_mode,providers!inner(verification_status)&processor=eq.paystack&status=eq.active&providers.verification_status=eq.verified&limit=1001", server);
    if (!Array.isArray(rows)) throw Error("Invalid mapping response");
    report(rows.length > 0 && rows.length < 1000 && rows.every(row => row.checkout_mode === "test"),
      "Active test-only payout mappings for verified providers");
    return rows.map(row => row.subaccount_code);
  });
}

async function paystack(env, mappings) {
  const valid = new Set();
  let count = 0;
  for (let page = 1; ; page++) {
    const result = await json("https://api.paystack.co/subaccount?perPage=100&page=" + page,
      { Authorization: "Bearer " + env.PAYSTACK_TEST_SECRET_KEY });
    if (result.status !== true || !Array.isArray(result.data) || !Number.isSafeInteger(result.meta?.total))
      throw Error("Invalid subaccount response");
    for (const row of result.data) if (eligible(row)) valid.add(row.subaccount_code);
    count += result.data.length;
    if (count === result.meta.total) break;
    if (!result.data.length || page >= 100) throw Error("Incomplete list");
  }
  report(true, "Paystack test key accepted");
  report(valid.size > 0, valid.size + " verified active test NGN subaccounts of " + count);
  if (mappings) report(mappings.length > 0 && new Set(mappings).size === mappings.length &&
    mappings.every(code => valid.has(code)), "Every mapped account has independent Paystack verification");
}

export function paymentMatches(reference, row, payment) {
  return payment?.domain === "test" && payment.reference === reference &&
    payment.status === "success" && payment.currency === "NGN" &&
    Number.isSafeInteger(payment.amount) && payment.amount > 0 &&
    payment.amount === row.student_total_kobo && payment.amount === row.paid_kobo &&
    Number.isSafeInteger(payment.fees) && payment.fees >= 0 &&
    payment.fees === row.processing_fee_kobo;
}

async function checkPayment(env, ref, reference) {
  if (!/^dccr_[0-9a-f]{32}$/.test(reference)) throw Error("Invalid test reference");
  const statement = read("scripts/testing-payment.sql").replace(/^--.*$/gm, "").trim();
  const rows = query(ref, statement.replace("TEST_REFERENCE", reference));
  if (rows.length !== 1) throw Error("Expected one test payment");
  const [row] = rows;
  // Direct API verification is a GET. Never call the application allocation callback.
  const result = await json("https://api.paystack.co/transaction/verify/" + reference,
    { Authorization: "Bearer " + env.PAYSTACK_TEST_SECRET_KEY });
  report(result.status === true && paymentMatches(reference, row, result.data),
    "Gateway test amount, currency, charge and reference agree with the verified obligation");
  report(row.balanced && row.verified_entries === 1, "One verified payment and balanced fee split");
  report(row.successful_deliveries > 0, "Signed charge.success delivery with the correct amount");
  if (row.booking_status === "cancelled")
    report(row.liability_only, "Approved cancellation recorded without a payment");
  else report(row.booking_status === "allocated" && row.allocation_records === 1, "Single allocation");
  if (row.reconciliation_status === "awaiting_statement")
    console.log("PENDING Independent settlement evidence");
  else report(row.reconciliation_status === "matched", "Matched recipient statements");
}

export async function webhookChecks(origin, env, send = request) {
  // A deliberately incomplete JSON object cannot reach the event claim or payment code.
  const body = '{"probe":"' + randomUUID() + '"';
  const url = origin + "/api/payments/paystack/webhook";
  const mac = (key, data) => createHmac("sha512", key).update(data).digest("hex");
  const checks = [];
  async function probe(label, signature, status, error) {
    const r = await send(url, { method: "POST", body, headers: {
      "content-type": "application/json", ...signature,
    } });
    checks.push([r.status === status && (await r.json()).error === error, label]);
  }
  await probe("Webhook rejects unsigned input", {}, 401, "Invalid webhook signature.");
  await probe("Legacy test signature reaches payload validation", {
    "x-paystack-signature": mac(env.PAYSTACK_TEST_SECRET_KEY, body),
  }, 400, "Invalid payload.");
  const key = env.PAYSTACK_TEST_WEBHOOK_SIGNING_SECRET;
  if (/^whsec_\S+$/.test(key ?? "")) {
    const t = Math.floor(Date.now() / 1000);
    await probe("Timestamped test signature reaches payload validation", {
      "paystack-signature": "t=" + t + ",v1=whk_probe:" + mac(key, t + "." + body),
    }, 400, "Invalid payload.");
  }
  return checks;
}

async function siteChecks(origin, env, confirmedProject) {
  if (!/^https:\/\/[a-z0-9][a-z0-9.-]+\.netlify\.app$/.test(origin) || new URL(origin).origin !== origin)
    throw Error("Invalid test origin");
  for (const [path, type, next] of [
    ["/auth/confirm", "signup", "/account"],
    ["/auth/recover", "recovery", "/auth/reset-password"],
  ]) {
    const target = new URL(path, origin);
    target.searchParams.set("next", next);
    if (confirmedProject) {
      // A nonce with no account, email or valid token tests allow-list fallback.
      const verify = new URL("/auth/v1/verify", env.NEXT_PUBLIC_SUPABASE_URL);
      verify.search = new URLSearchParams({ type, token: "invalid-" + randomUUID(), redirect_to: target.href });
      const response = await request(verify);
      const actual = new URL(response.headers.get("location"));
      report(actual.origin === origin && actual.pathname === path && actual.searchParams.get("next") === next,
        "Supabase allows " + path);
    }
    report((await request(target)).status === 200, "Netlify serves " + path);
  }
  report((await request(origin + "/auth/reset-password")).status === 200, "Password reset page");
  const callback = await request(origin + "/book/payment/verify");
  report([302,303,307].includes(callback.status) &&
    new URL(callback.headers.get("location"), origin).href === origin + "/account/bookings",
    "Callback without reference stays on test origin");
  for (const [ok, label] of await webhookChecks(origin, env)) report(ok, label);
}

async function main() {
  const { values } = parseArgs({ options: {
    reference: { type: "string" }, env: { type: "string" }, "test-ref": { type: "string" },
    "test-site": { type: "string" }, paystack: { type: "boolean" },
  } });
  const files = readdirSync("supabase/migrations");
  const ordered = migrationPlan(files, []);
  console.log(ordered.length + " local migrations, last " + ordered.at(-1));
  if (!values.env) {
    if (Object.keys(values).length) throw Error("Missing explicit env file");
    console.log("Offline inventory only. Remote history unknown.");
    for (const file of ordered) console.log(file);
    return;
  }
  const source = read(values.env);
  const env = parseEnv(source);
  const urls = source.split(/\r?\n/).filter(line => /^\s*(?:export\s+)?NEXT_PUBLIC_SUPABASE_URL\s*=/.test(line));
  if (!urls.length || urls.some(line => parseEnv(line).NEXT_PUBLIC_SUPABASE_URL !== env.NEXT_PUBLIC_SUPABASE_URL)) {
    report(false, "Missing or conflicting project URLs");
    return;
  }
  if (urls.length > 1) console.log("WARN Duplicate equivalent project URLs in local file");
  const paymentSafe = testOnly(env);
  report(paymentSafe, "Dedicated test key, test checkout only, no live or legacy credentials");
  report(/^whsec_\S+$/.test(env.PAYSTACK_TEST_WEBHOOK_SIGNING_SECRET ?? ""), "Timestamped webhook signing secret format");
  const ref = values["test-ref"];
  const confirmed = !!ref && targetMatches(env, ref);
  let mappings;
  if (ref) {
    report(confirmed, "Explicit project matches supplied test configuration");
    if (confirmed) mappings = await supabase(env, ref, files);
  }
  if (values.paystack && paymentSafe) await section("Paystack", () => paystack(env, mappings));
  if (values.reference) {
    if (confirmed && paymentSafe && values.paystack)
      await section("Test receipt", () => checkPayment(env, ref, values.reference));
    else report(false, "Receipt check requires a confirmed project and --paystack");
  }
  const site = values["test-site"];
  if (site) {
    const local = /^http:\/\/localhost(?::\d+)?$/.test(env.NEXT_PUBLIC_SITE_URL);
    if (local) console.log("Local site URL detected. Use the explicit test origin on Netlify.");
    else report(site === env.NEXT_PUBLIC_SITE_URL, "Test origin matches intended build and runtime URL");
    if (paymentSafe && (site === env.NEXT_PUBLIC_SITE_URL || (local && confirmed)))
      await section("Test site", () => siteChecks(site, env, confirmed));
    else report(false, "Site probe needs a confirmed test target and test-only credentials");
  }
  if (!confirmed || !values.paystack || !site) console.log("Partial check only. Unselected integrations were skipped.");
}

if (import.meta.main) main().catch(() => {
  console.error("Readiness check stopped. Check arguments, test file, and migration names.");
  process.exitCode = 1;
});
