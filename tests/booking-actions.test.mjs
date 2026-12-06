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

mock.module(file("src/lib/data/account.ts"), {
  namedExports: { getCurrentAccount: async () => account },
});
mock.module(file("src/lib/data/room-bookings.ts"), {
  namedExports: {
    createExactRoomHold: (...args) => create(...args),
    findExactRoomBooking: (...args) => find(...args),
  },
});
mock.module("next/navigation.js", {
  namedExports: {
    redirect: (url) => { throw new Error(`REDIRECT:${url}`); },
  },
});

const { confirmRoomHold, recoverRoomHold } = await import("../src/app/book/actions.ts");
const { startAccommodationPayment } = await import("../src/app/payments/actions.ts");

function form() {
  const data = new FormData();
  data.set("physicalRoomId", room);
  data.set("sessionId", session);
  data.set("idempotencyKey", key);
  return data;
}

test("authenticated hold sends only server-validated room, session, and idempotency key", async () => {
  const calls = [];
  create = async (...args) => { calls.push(args); return booking; };
  const data = form();
  data.set("price", "1");
  data.set("available", "true");
  await assert.rejects(confirmRoomHold({ error: "" }, data), /REDIRECT:\/book\/status/);
  await assert.rejects(confirmRoomHold({ error: "" }, data), /REDIRECT:\/book\/status/);
  assert.deepEqual(calls, [[room, session, key], [room, session, key]]);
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

test("an existing active claim is reported", async () => {
  create = async () => { throw new Error("already have an active room claim"); };
  assert.match((await confirmRoomHold({ error: "" }, form())).error, /active room claim/);
});

test("recovery only looks up the original request and redirects to its booking", async () => {
  let args;
  find = async (...values) => { args = values; return booking; };
  await assert.rejects(recoverRoomHold({ error: "" }, form()), /REDIRECT:\/book\/status/);
  assert.deepEqual(args, [room, session, key]);
  find = async () => null;
  assert.match((await recoverRoomHold({ error: "" }, form())).error, /No booking was created/);
});

test("legacy inspection checkout is disabled instead of starting a non-exact-room payment", async () => {
  await assert.rejects(startAccommodationPayment(), /REDIRECT:\/account\?error=/);
});
