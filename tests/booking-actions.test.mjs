import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { mock, test } from "node:test";

const file = (path) => pathToFileURL(resolve(path)).href;
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith("@/")) {
      return nextResolve(file(`src/${specifier.slice(2)}.ts`), context);
    }
    if (specifier === "next/navigation") {
      return nextResolve("next/navigation.js", context);
    }
    if (specifier === "next/cache") {
      return nextResolve("next/cache.js", context);
    }
    return nextResolve(specifier, context);
  },
});

const room = "70000000-0000-4000-8000-000000000001";
const session = "60000000-0000-4000-8000-000000000001";
const key = "80000000-0000-4000-8000-000000000001";
const booking = "90000000-0000-4000-8000-000000000001";
let account = { user: { id: "student" }, profile: { role: "student" } };
let create;
let find;
let prepare = async () => {};
let savedRows = [];
let savedWrites = [];

mock.module(file("src/lib/data/account.ts"), {
  namedExports: { getCurrentAccount: async () => account },
});
mock.module(file("src/lib/data/room-bookings.ts"), {
  namedExports: {
    createExactRoomHold: (...args) => create(...args),
    findExactRoomBooking: (...args) => find(...args),
  },
});
mock.module(file("src/lib/data/payment-obligations.ts"), {
  namedExports: { prepareExactRoomPaymentObligation: (...args) => prepare(...args) },
});
mock.module("next/navigation.js", {
  namedExports: {
    redirect: (url) => { throw new Error(`REDIRECT:${url}`); },
  },
});
mock.module("next/cache.js", {
  namedExports: { revalidatePath: () => undefined },
});
mock.module(file("src/lib/supabase/authenticated-rest.ts"), {
  namedExports: {
    supabaseAuthenticatedRest: async (path, options) => {
      if (options?.method) savedWrites.push({ path, method: options.method });
      return savedRows;
    },
  },
});

const { confirmRoomHold, recoverRoomHold } = await import("../src/app/book/actions.ts");
const { startAccommodationPayment } = await import("../src/app/payments/actions.ts");
const { toggleSavedProperty } = await import("../src/app/properties/save-actions.ts");

function form() {
  const data = new FormData();
  data.set("physicalRoomId", room);
  data.set("idempotencyKey", key);
  return data;
}

test("authenticated hold sends room and idempotency key but ignores a client session", async () => {
  const calls = [];
  create = async (...args) => { calls.push(args); return booking; };
  const data = form();
  data.set("sessionId", session);
  data.set("price", "1");
  data.set("available", "true");
  const quotes = []; prepare = async (id) => { quotes.push(id); };
  await assert.rejects(confirmRoomHold({ error: "" }, data), /REDIRECT:\/book\/checkout\?bookingId=/);
  await assert.rejects(confirmRoomHold({ error: "" }, data), /REDIRECT:\/book\/checkout\?bookingId=/);
  assert.deepEqual(calls, [[room, key], [room, key]]);
  assert.deepEqual(quotes, [booking, booking]);
});

test("a successful hold remains accessible when preparing its payment summary fails", async () => {
  create = async () => booking;
  prepare = async () => { throw new Error("internal details"); };
  await assert.rejects(confirmRoomHold({ error: "" }, form()), (error) => /REDIRECT:\/book\/checkout\?/.test(error.message) && /paymentSummary=error/.test(error.message) && !error.message.includes("internal details"));
  prepare = async () => {};
});

test("an invalid hold response cannot advance to checkout", async () => {
  create = async () => "not-a-booking";
  prepare = () => { throw new Error("must not prepare"); };
  assert.match((await confirmRoomHold({ error: "" }, form())).error, /could not be confirmed/);
  prepare = async () => {};
});

test("invalid inputs and non-students cannot create a hold", async () => {
  create = () => { throw new Error("should not be called"); };
  const data = form();
  data.set("physicalRoomId", "not-a-room");
  assert.match((await confirmRoomHold({ error: "" }, data)).error, /valid room/);
  account = { user: { id: "provider" }, profile: { role: "provider" } };
  assert.match((await confirmRoomHold({ error: "" }, form())).error, /student account/);
  account = { user: { id: "student" }, profile: { role: "student" } };
});

test("a rejected room is not silently replaced", async () => {
  create = async () => { throw new Error("No verified occupancy unit remains"); };
  assert.match((await confirmRoomHold({ error: "" }, form())).error, /exact room is no longer available/);
});

test("booking is blocked with a clear message when the property's institution has no open session", async () => {
  create = async () => {
    throw new Error("No open academic session is currently available for this property institution.");
  };
  assert.match(
    (await confirmRoomHold({ error: "" }, form())).error,
    /agency has not opened a valid academic session for this property's institution/,
  );
});

test("an existing active claim is reported", async () => {
  create = async () => { throw new Error("already have an active room claim"); };
  assert.match((await confirmRoomHold({ error: "" }, form())).error, /active room claim/);
});

test("recovery finds the original request without a client-selected session", async () => {
  let args;
  find = async (...values) => { args = values; return booking; };
  const data = form();
  data.set("sessionId", session);
  await assert.rejects(recoverRoomHold({ error: "" }, data), /REDIRECT:\/book\/status/);
  assert.deepEqual(args, [room, key]);
  find = async () => null;
  assert.match((await recoverRoomHold({ error: "" }, form())).error, /No booking was created/);
});

test("legacy inspection checkout is disabled instead of starting a non-exact-room payment", async () => {
  await assert.rejects(startAccommodationPayment(), /REDIRECT:\/account\/payments\?error=/);
});

test("saving a home already on the shortlist never removes it", async () => {
  savedRows = [{ property_id: "home" }];
  savedWrites = [];
  const data = new FormData();
  data.set("propertyId", "home");
  data.set("propertySlug", "test-home");
  data.set("intent", "save");
  const state = { saved: false, status: "idle", message: "" };
  assert.equal((await toggleSavedProperty(state, data)).saved, true);
  assert.deepEqual(savedWrites, []);
  data.set("intent", "remove");
  assert.equal((await toggleSavedProperty({ ...state, saved: true }, data)).saved, false);
  assert.equal(savedWrites[0].method, "DELETE");
});
