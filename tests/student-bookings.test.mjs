import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { mock, test } from "node:test";

const file = (path) => pathToFileURL(resolve(path)).href;
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "server-only") return { url: "data:text/javascript,export%20%7B%7D", shortCircuit: true };
    if (specifier.startsWith("@/")) return nextResolve(file(`src/${specifier.slice(2)}.ts`), context);
    return nextResolve(specifier, context);
  },
});
let response = [];
let failure;
let call;
let handler;
mock.module(file("src/lib/supabase/authenticated-rest.ts"), {
  namedExports: { supabaseAuthenticatedRest: async (path, options) => {
    call = { path, options };
    if (failure) throw failure;
    if (handler) return handler(path, options);
    return response;
  } },
});
const { getStudentExactRoomBookings, getExactRoomBooking } = await import("../src/lib/data/room-bookings.ts");

test("dashboard retrieves only the authenticated student's exact-room bookings", async () => {
  response = [{ booking_id: "booking", room_code: "A-12" }];
  assert.deepEqual(await getStudentExactRoomBookings(), { status: "available", bookings: response });
  assert.equal(call.path, "rpc/get_own_exact_room_bookings");
  assert.deepEqual(JSON.parse(call.options.body), {});
});

test("missing booking history is explicit and other errors are not hidden", async () => {
  failure = new Error('{"code":"PGRST202"}');
  assert.deepEqual(await getStudentExactRoomBookings(), { status: "unavailable" });
  failure = new Error('{"code":"XX000"}');
  await assert.rejects(getStudentExactRoomBookings(), /XX000/);
  failure = undefined;
});

test("booking status checks that room and occupancy token match the allocation", async () => {
  let allocationSlot = "slot-a";
  handler = (path) => {
    if (path === "rpc/get_own_exact_room_booking") return [{ booking_id: "booking", room_id: "room", status: "allocated" }];
    if (path.startsWith("room_reservations?")) return [{ occupancy_slot_id: "slot-a" }];
    if (path.startsWith("room_allocations?")) {
      assert.match(path, /property_room_id=eq\.room/);
      return [{ occupancy_slot_id: allocationSlot }];
    }
    throw new Error("Unexpected request");
  };
  assert.equal((await getExactRoomBooking("booking")).allocation_confirmed, true);
  allocationSlot = "slot-b";
  assert.equal((await getExactRoomBooking("booking")).allocation_confirmed, false);
  allocationSlot = null;
  assert.equal((await getExactRoomBooking("booking")).allocation_confirmed, false);
  handler = undefined;
});
