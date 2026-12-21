import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import test from "node:test";
import ts from "typescript";

const mocks = {
  "next/navigation": "export function redirect(url) { throw new Error(`REDIRECT:${url}`); }",
  "@/lib/data/admin": "export async function getListingDetailStatuses() { return new Map(); } export async function requireAdmin() {}",
  "@/lib/admin/admin-session": "export async function getAdminSession() { return {email:'admin@example.test'}; }",
  "@/lib/property-images": "export const PROPERTY_DETAIL_STAGING_BUCKET='property-detail-staging'; export const PROPERTY_IMAGE_BUCKET='property-images';",
  "@/lib/supabase/secret-rest": `
    export async function getPrivateStorageObject() { return globalThis.photoPublicationTest.response; }
    export async function copyStorageObject(...args) { globalThis.photoPublicationTest.copies.push(args); }
    export async function supabaseSecretRest(path) {
      globalThis.photoPublicationTest.requests.push(path);
      if (path.startsWith('property_detail_submissions?')) return [{property_id:'property',photo_paths:['property/submission/photo.jpg'],photos_published_at:null}];
      if (path === 'rpc/publish_property_with_rooms') return 'property';
      return null;
    }
  `,
};

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "@/lib/admin/rest") return { url: "data:text/javascript,"+encodeURIComponent(mocks["@/lib/supabase/secret-rest"].replace("function supabaseSecretRest","function adminRest")), shortCircuit:true };
    if (specifier in mocks) {
      return { url: `data:text/javascript,${encodeURIComponent(mocks[specifier])}`, shortCircuit: true };
    }
    if (specifier === "@/lib/supabase/storage-object-not-found") {
      return { url: new URL("../src/lib/supabase/storage-object-not-found.ts", import.meta.url).href, shortCircuit: true };
    }
    if (specifier === "@/lib/provider/listing-progress") {
      return { url: new URL("../src/lib/provider/listing-progress.ts", import.meta.url).href, shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url.endsWith("/src/app/admin/reviews/actions.ts")) {
      return {
        format: "module",
        shortCircuit: true,
        source: ts.transpileModule(readFileSync(new URL(url), "utf8"), {
          compilerOptions: { module: ts.ModuleKind.ESNext },
        }).outputText,
      };
    }
    return nextLoad(url, context);
  },
});

const { reviewPropertyDetails } = await import("../src/app/admin/reviews/actions.ts");

async function retryPhotoPublication(response) {
  globalThis.photoPublicationTest = { response, copies: [], requests: [] };
  const form = new FormData();
  form.set("submissionId", "submission");
  form.set("decision", "publish_listing");
  form.set("detailStatus", "approved");
  form.set("detailOffset", "25");
  const redirect = await reviewPropertyDetails(form).catch((error) => error.message);
  return { ...globalThis.photoPublicationTest, redirect };
}

test("copies an approved photo when Storage reports a missing object as HTTP 400", async () => {
  const result = await retryPhotoPublication(Response.json(
    { statusCode: "404", error: "not_found", message: "Object not found" },
    { status: 400 },
  ));
  assert.equal(result.copies.length, 1);
  assert.deepEqual(result.copies[0], ["property-detail-staging", "property-images", "property/submission/photo.jpg"]);
  assert.ok(result.requests.includes("rpc/finish_property_detail_photo_publication"));
  assert.ok(result.requests.indexOf("rpc/publish_property_with_rooms") > result.requests.indexOf("rpc/finish_property_detail_photo_publication"));
  const destination = new URL(result.redirect.slice("REDIRECT:".length), "https://workspace.invalid");
  assert.equal(destination.pathname, "/admin/reviews");
  assert.ok(destination.searchParams.has("message"));
  assert.equal(destination.searchParams.get("detailStatus"), "approved");
  assert.equal(destination.searchParams.get("detailOffset"), "25");
  assert.equal(destination.hash, "#action-feedback");
});

test("does not copy or finish publication after an unrelated Storage error", async () => {
  const originalError = console.error;
  console.error = () => {};
  try {
    const result = await retryPhotoPublication(Response.json(
      { statusCode: "404", error: "not_found", message: "Bucket not found" },
      { status: 400 },
    ));
    assert.equal(result.copies.length, 0);
    assert.ok(!result.requests.includes("rpc/finish_property_detail_photo_publication"));
    assert.ok(!result.requests.includes("rpc/publish_property_with_rooms"));
    assert.match(result.redirect, /error=/);
  } finally {
    console.error = originalError;
  }
});
