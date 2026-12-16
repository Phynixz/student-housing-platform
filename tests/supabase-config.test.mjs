import assert from "node:assert/strict";
import { test } from "node:test";

const { supabasePublicConfig } = await import("../src/lib/supabase/config.ts");

test("requires explicit Supabase configuration instead of falling back to another project", () => {
  const names = ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"];
  const previous = Object.fromEntries(names.map((name) => [name, process.env[name]]));
  try {
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    assert.throws(() => supabasePublicConfig.url, /NEXT_PUBLIC_SUPABASE_URL/);
    assert.throws(() => supabasePublicConfig.publishableKey, /NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY/);
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://development.example.test";
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_example";
    assert.equal(supabasePublicConfig.url, "https://development.example.test");
    assert.equal(supabasePublicConfig.publishableKey, "sb_publishable_example");
    process.env.NEXT_PUBLIC_SUPABASE_URL = " ";
    assert.throws(() => supabasePublicConfig.url, /NEXT_PUBLIC_SUPABASE_URL/);
  } finally {
    for (const name of names) {
      if (previous[name] === undefined) delete process.env[name];
      else process.env[name] = previous[name];
    }
  }
});
