import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { mock, test } from "node:test";

const file = (path) => pathToFileURL(resolve(path)).href;
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "server-only")
      return { url: "data:text/javascript,export%20%7B%7D", shortCircuit: true };
    if (specifier === "next/navigation") return nextResolve("next/navigation.js", context);
    if (specifier.startsWith("@/")) return nextResolve(file(`src/${specifier.slice(2)}.ts`), context);
    return nextResolve(specifier, context);
  },
});

let authorized = true;
const audit = [];
mock.module(file("src/lib/admin/rest.ts"), {
  namedExports: { adminRest: async (_, options) => audit.push(JSON.parse(options.body)) },
});
mock.module(file("src/lib/admin/audit.ts"), { namedExports: { recordFailure: async () => {} } });
let verify;
mock.module("next/navigation.js", {
  namedExports: {
    redirect: (url) => {
      throw new Error(`REDIRECT:${url}`);
    },
  },
});
mock.module(file("src/lib/data/admin.ts"), {
  namedExports: {
    requireAdmin: async () => {
      if (!authorized) throw new Error("forbidden");
      return { email: "finance@example.test" };
    },
  },
});
mock.module(file("src/lib/payments/exact-room.ts"), {
  namedExports: { verifyAndAllocateExactRoom: (...args) => verify(...args) },
});
const { reconcileRoomPayment } = await import("../src/app/admin/payments/reconciliation-actions.ts");
const reference = `dccr_${"a".repeat(32)}`;
function form(value = reference) {
  const data = new FormData();
  data.set("reference", value);
  data.set("reason", "Confirm receipt");
  return data;
}

test("reconciliation requires admin authorization and a valid reference", async () => {
  verify = () => {
    throw new Error("must not verify");
  };
  authorized = false;
  await assert.rejects(reconcileRoomPayment(form()), /forbidden/);
  authorized = true;
  await assert.rejects(reconcileRoomPayment(form("invalid")), /Invalid/);
});

test("admin reconciliation independently verifies and reports unresolved allocation", async () => {
  const calls = [];
  verify = async (...args) => {
    calls.push(args);
    return { status: "allocation_pending" };
  };
  await assert.rejects(reconcileRoomPayment(form()), /allocation\+still\+needs\+reconciliation/i);
  assert.deepEqual(
    audit.map((event) => event.action),
    ["started", "allocation_pending"],
  );
  assert.equal(audit[1].actor, "finance@example.test");
  assert.deepEqual(calls, [[reference, { admin: true, reason: "Confirm receipt" }]]);
});
