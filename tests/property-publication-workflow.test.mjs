import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import test from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

const reactUrl = import.meta.resolve("react");
const mocks = {
  "@/components/provider/RefreshReviewStatus": "export default function RefreshReviewStatus() { return null; }",
  "next/navigation": "export function redirect(url) { throw new Error(`REDIRECT:${url}`); }",
  "next/link": `import {createElement} from "${reactUrl}"; export default function Link({href,children,...props}) { return createElement("a",{href,...props},children); }`,
  "@/lib/data/admin": "export async function requireAdmin() { if (!globalThis.workflow.admin) throw new Error('ADMIN_REQUIRED'); } export async function getListingDetailStatuses(ids) { const result = globalThis.workflow.detailsResult; return result.status === 'available' ? new Map(ids.map(id => [id, result.submissions[0] ?? null])) : new Map(); }",
  "@/lib/admin/admin-session": "export async function getAdminSession() { return {email:'admin@example.test'}; }",
  "@/lib/data/landlord-auth": "export async function requireLandlord() { return {provider:{id:'owner'}}; }",
  "@/lib/data/property-details": "export async function getLatestPropertyDetailsStatuses() { return globalThis.workflow.detailsResult; }",
  "@/lib/property-images": "export const PROPERTY_DETAIL_STAGING_BUCKET='staging'; export const PROPERTY_IMAGE_BUCKET='images';",
  "@/lib/supabase/secret-rest": `
    export async function getPrivateStorageObject() { return new Response(null, {status:404}); }
    export async function copyStorageObject(...args) {
      globalThis.workflow.copies.push(args);
      if (globalThis.workflow.photoCopyFails) throw new Error('Storage unavailable');
    }
    export async function supabaseSecretRest(path, options) { return globalThis.workflow.secret(path, options); }
  `,
  "@/lib/supabase/authenticated-rest": `
    export async function supabaseAuthenticatedRest(path, options) { return globalThis.workflow.authenticated(path, options); }
  `,
};

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier in mocks) {
      return { url: `data:text/javascript,${encodeURIComponent(mocks[specifier])}`, shortCircuit: true };
    }
    if (specifier === "@/lib/supabase/storage-object-not-found") {
      return { url: new URL("../src/lib/supabase/storage-object-not-found.ts", import.meta.url).href, shortCircuit: true };
    }
    if (specifier === "@/lib/provider/listing-progress") {
      return { url: new URL("../src/lib/provider/listing-progress.ts", import.meta.url).href, shortCircuit: true };
    }
    if (specifier === "@/lib/portal-status") {
      return { url: new URL("../src/lib/portal-status.ts", import.meta.url).href, shortCircuit: true };
    }
    if (specifier === "@/components/portal/StatusPill") {
      return { url: new URL("../src/components/portal/StatusPill.tsx", import.meta.url).href, shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url.endsWith(".tsx") || url.endsWith("/src/app/admin/reviews/actions.ts") || url.endsWith("/src/app/provider/properties/actions.ts")) {
      return {
        format: "module",
        shortCircuit: true,
        source: ts.transpileModule(readFileSync(new URL(url), "utf8"), {
          compilerOptions: { module: ts.ModuleKind.ESNext, jsx: ts.JsxEmit.ReactJSX },
        }).outputText,
      };
    }
    return nextLoad(url, context);
  },
});

const { approveProperty, rejectProperty, reviewPropertyDetails, verifyProvider } = await import("../src/app/admin/reviews/actions.ts");
const { submitPropertyForReview } = await import("../src/app/provider/properties/actions.ts");
const { getPropertyNextAction, listingSubmissionBlocker } = await import("../src/lib/provider/listing-progress.ts");
const { default: PropertySubmissionProgress } = await import("../src/components/provider/PropertySubmissionProgress.tsx");
const { createElement } = await import("react");

function renderProgress(overrides = {}) {
  return renderToStaticMarkup(createElement(PropertySubmissionProgress, {
    propertyId: "property", detailStatus: "approved", publicationStatus: "draft",
    verificationStatus: "unverified", roomTypeCount: 1,
    description: "A sufficiently detailed property description.", photoCount: 1,
    ...overrides,
  }));
}

test("approved details awaiting publication direct the landlord to the agency", () => {
  const html = renderProgress();
  assert.match(html, /details approved/i);
  assert.match(html, /awaiting publication/i);
  assert.match(html, /agency needs to finish publication/i);
  assert.doesNotMatch(html, /submit listing for review/i);
});

test("property progress does not offer listing submission before details are approved", () => {
  const pending = renderProgress({ detailStatus: "pending_review", photoCount: 1 });
  assert.match(pending, /reviewing the submitted details/i);
  assert.doesNotMatch(pending, /submit listing for review/i);
  const unavailable = renderProgress({ detailStatus: undefined, photoCount: 1 });
  assert.match(unavailable, /review status is unavailable/i);
  assert.doesNotMatch(unavailable, /submit listing for review/i);
});

test("approved details show missing requirements and the next actionable link", () => {
  const html = renderProgress({ description: "", photoCount: 0 });
  assert.match(html, /description.*20 characters/i);
  assert.match(html, /listing photo/i);
  assert.match(html, /href="\/provider\/properties\/property\/edit"/);
  assert.equal(getPropertyNextAction({
    id: "property", description: "A sufficiently detailed property description.",
    property_images: [], publication_status: "draft",
  }, "approved").href, "/provider/properties/property/details#property-photos");
  assert.match(renderProgress({ description: "" }), /description.*20 characters/i);
  assert.match(renderProgress({ photoCount: 0 }), /href="\/provider\/properties\/property\/details#property-photos"/);
});

test("approved details explain pending photo publication without directing another upload", () => {
  const html = renderProgress({ photoCount: 0, photoPublicationPending: true });
  assert.match(html, /agency.*finishing the photo update/i);
  assert.doesNotMatch(html, /add property photos/i);
});

test("approved details with a listing under review show a waiting state", () => {
  const html = renderProgress({ publicationStatus: "pending_review", verificationStatus: "pending" });
  assert.match(html, /listing awaiting approval/i);
  assert.match(html, /not published/i);
  assert.doesNotMatch(html, /submit your listing/i);
});

test("approved details on a published listing do not ask for another submission", () => {
  const html = renderProgress({ publicationStatus: "published", verificationStatus: "verified" });
  assert.match(html, /students can find this property/i);
  assert.doesNotMatch(html, /not published|submit your listing/i);
  const missingType = renderProgress({ publicationStatus: "published", verificationStatus: "verified", roomTypeCount: 0 });
  assert.match(missingType, /room type.*before.*students/i);
  assert.match(renderProgress({ publicationStatus: "published", verificationStatus: "pending" }), /agency needs to verify this listing before students can find it/i);
  assert.match(renderProgress({ publicationStatus: "archived" }), /property is archived/i);
  assert.match(renderProgress({ publicationStatus: "rejected" }), /listing returned/i);
});

test("landlord shortcuts follow listing requirements and keep details review independent", () => {
  const draft = { id: "property", description: "A hostel near the university campus.", property_images: [], publication_status: "draft" };
  assert.equal(getPropertyNextAction({ ...draft, description: "Short" }, null).href, "/provider/properties/property/edit");
  assert.equal(getPropertyNextAction(draft, "pending_review"), null);
  assert.equal(getPropertyNextAction(draft, "draft").label, "Continue registration");
  assert.equal(getPropertyNextAction(draft, null).href, "/provider/properties/property/images");
  assert.equal(getPropertyNextAction({ ...draft, property_images: [{}] }, null).href, "/provider/properties/property#agency-review");
  assert.equal(getPropertyNextAction({ ...draft, publication_status: "published" }, null).href, "/provider/properties/property/details");
  assert.equal(getPropertyNextAction({ ...draft, publication_status: "pending_review" }, "changes_requested").href, "/provider/properties/property/details");
  assert.equal(getPropertyNextAction({ ...draft, publication_status: "published" }, undefined), null);
});

test("listing submission progress waits for details approval and photo publication", () => {
  const ready = {
    id: "property", description: "A hostel near the university campus.",
    property_images: [{ id: "photo" }], publication_status: "draft",
  };
  assert.equal(getPropertyNextAction(ready, "draft").label, "Continue registration");
  assert.equal(getPropertyNextAction(ready, "pending_review"), null);
  assert.equal(getPropertyNextAction(ready, "changes_requested").label, "Review details feedback");
  assert.equal(getPropertyNextAction(ready, "approved", true), null);
  assert.equal(getPropertyNextAction(ready, "approved"), null);
  assert.equal(getPropertyNextAction(ready, undefined), null);
  assert.match(listingSubmissionBlocker({
    detailsAvailable: false, detailStatus: undefined, photoPublicationPending: false,
  }), /review status is unavailable/i);
});

function form(values) {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

function setup({
  admin = true, propertyStatus = "pending_review", providerStatus = "verified",
  draft = null, listing = {}, detailsResult = {
    status: "available",
    submissions: [{ status: "approved", photo_paths: [], photos_published_at: null }],
  },
} = {}) {
  const state = { admin, calls: [], copies: [], detailsResult };
  state.secret = async (path, options = {}) => {
    state.calls.push({ path, ...options });
    if (path.startsWith("properties?") && !options.method) return [{
      id: "property", provider_id: "owner", publication_status: propertyStatus,
      description: "A sufficiently detailed property description.",
      property_images: [{ id: "photo" }], room_types: [{ id: "room-type" }], ...listing,
    }];
    if (path.startsWith("providers?")) return [{ id: "owner", verification_status: providerStatus }];
    if (path === "rpc/record_listing_review") return JSON.parse(options.body).p_target_id;
    if (path === "rpc/review_property_details") return "property";
    if (path === "rpc/publish_approved_property_details") return "property";
    if (path.startsWith("property_detail_submissions?")) return [{ property_id: "property", photo_paths: ["property/submission/photo.jpg"], photos_published_at: null }];
    if (path === "rpc/finish_property_detail_photo_publication") return "property";
    throw new Error(`Unexpected secret request: ${path}`);
  };
  state.authenticated = async (path, options = {}) => {
    state.calls.push({ path, ...options });
    return options.method === "PATCH" ? [{ id: "property" }] : draft ? [draft] : [];
  };
  globalThis.workflow = state;
  return state;
}

async function redirected(action) {
  await assert.rejects(action, /REDIRECT:/);
}

test("landlord submission checks ownership, description and photos before moving to review", async () => {
  let state = setup({ draft: { id: "property", description: "Short", property_images: [{ id: "photo" }] } });
  let result = await submitPropertyForReview({}, form({ propertyId: "property" }));
  assert.match(result.error, /description/i);
  assert.equal(state.calls.length, 1);
  assert.match(state.calls[0].path, /provider_id=eq\.owner/);
  assert.match(state.calls[0].path, /publication_status=in\.\(draft,rejected\)/);

  state = setup({ draft: { id: "property", description: "A sufficiently detailed property description.", property_images: [] } });
  result = await submitPropertyForReview({}, form({ propertyId: "property" }));
  assert.match(result.error, /photograph/i);
  assert.equal(state.calls.length, 1);

  state = setup({ draft: { id: "property", description: "A sufficiently detailed property description.", property_images: [{ id: "photo" }] } });
  await redirected(submitPropertyForReview({}, form({ propertyId: "property" })));
  assert.match(state.calls[1].path, /provider_id=eq\.owner/);
  assert.deepEqual(JSON.parse(state.calls[1].body), { publication_status: "pending_review", verification_status: "pending" });
});

test("landlord cannot submit a listing while property details or their photos await agency approval", async () => {
  for (const status of ["draft", "pending_review", "changes_requested", "rejected"]) {
    const state = setup({
      draft: {
        id: "property",
        description: "A sufficiently detailed property description.",
        property_images: [{ id: "photo" }],
      },
      detailsResult: {
        status: "available",
        submissions: [{ status, photo_paths: [], photos_published_at: null }],
      },
    });
    const result = await submitPropertyForReview({}, form({ propertyId: "property" }));
    assert.match(result.error, /approve.*property details/i);
    assert.equal(state.calls.length, 1);
  }

  const state = setup({
    draft: {
      id: "property",
      description: "A sufficiently detailed property description.",
      property_images: [{ id: "photo" }],
    },
    detailsResult: {
      status: "available",
      submissions: [{
        status: "approved",
        photo_paths: ["property/submission/photo.jpg"],
        photos_published_at: null,
      }],
    },
  });
  const result = await submitPropertyForReview({}, form({ propertyId: "property" }));
  assert.match(result.error, /finish.*photos/i);
  assert.equal(state.calls.length, 1);

  const unavailable = setup({
    draft: {
      id: "property",
      description: "A sufficiently detailed property description.",
      property_images: [{ id: "photo" }],
    },
    detailsResult: { status: "unavailable" },
  });
  const unavailableResult = await submitPropertyForReview({}, form({ propertyId: "property" }));
  assert.match(unavailableResult.error, /review status is unavailable/i);
  assert.equal(unavailable.calls.length, 1);

  const legacy = setup({
    draft: {
      id: "property",
      description: "A sufficiently detailed property description.",
      property_images: [{ id: "photo" }],
    },
    detailsResult: { status: "available", submissions: [] },
  });
  await redirected(submitPropertyForReview({}, form({ propertyId: "property" })));
  assert.equal(legacy.calls.length, 2);
});

test("listing approval requires an admin, pending listing and verified provider", async () => {
  let state = setup({ admin: false });
  await assert.rejects(approveProperty(form({ propertyId: "property" })), /ADMIN_REQUIRED/);
  assert.equal(state.calls.length, 0);

  state = setup({ propertyStatus: "draft" });
  await redirected(approveProperty(form({ propertyId: "property" })));
  assert.equal(state.calls.length, 1);

  state = setup({ providerStatus: "pending" });
  await redirected(approveProperty(form({ propertyId: "property" })));
  assert.equal(state.calls.length, 2);

  state = setup();
  await redirected(approveProperty(form({ propertyId: "property", notes: "Reviewed" })));
  assert.equal(state.calls[2].path, "rpc/record_listing_review");
  assert.deepEqual(JSON.parse(state.calls[2].body), {
    p_action: "property_published", p_target_id: "property", p_notes: "Reviewed",
  });
  assert.equal(state.calls.length, 3);
});

test("listing approval fails closed when property details or photos are not ready", async () => {
  for (const [detailsResult, message] of [
    [{ status: "unavailable" }, /status is unavailable/i],
    [{ status: "available", submissions: [{ status: "pending_review", photo_paths: [], photos_published_at: null }] }, /approve the property details/i],
    [{ status: "available", submissions: [{ status: "approved", photo_paths: ["photo"], photos_published_at: null }] }, /finish publishing.*photos/i],
  ]) {
    const state = setup({ detailsResult });
    await assert.rejects(approveProperty(form({ propertyId: "property" })), (error) => {
      assert.match(decodeURIComponent(error.message.replaceAll("+", " ")), message);
      return true;
    });
    assert.ok(state.calls.every((call) => call.path !== "rpc/record_listing_review"));
  }
});

test("listing approval rejects missing listing requirements even for legacy pending submissions", async () => {
  for (const [listing, expected] of [
    [{ description: "x".repeat(19) }, /description.*20 characters/i],
    [{ description: " ".repeat(20) }, /description.*20 characters/i],
    [{ property_images: [] }, /photo/i],
  ]) {
    const state = setup({ listing });
    await assert.rejects(approveProperty(form({ propertyId: "property" })), (error) => {
      assert.match(decodeURIComponent(error.message.replaceAll("+", " ")), expected);
      return true;
    });
    assert.ok(state.calls.every((call) => call.path !== "rpc/record_listing_review"));
  }
});

test("listing approval accepts a trimmed description of exactly 20 characters", async () => {
  const state = setup({ listing: { description: `  ${"x".repeat(20)}  ` } });
  await redirected(approveProperty(form({ propertyId: "property" })));
  assert.equal(state.calls[2].path, "rpc/record_listing_review");
});

test("publishing without a room type does not imply students can find the listing", async () => {
  const state = setup({ listing: { room_types: [] } });
  await assert.rejects(approveProperty(form({ propertyId: "property" })), (error) => {
    const message = new URL(error.message.replace("REDIRECT:", ""), "https://example.test").searchParams.get("message");
    assert.match(message, /published.*room type.*students/i);
    return true;
  });
  assert.equal(state.calls[2].path, "rpc/record_listing_review");
});

test("listing rejection requires feedback and records its audit event", async () => {
  let state = setup();
  await redirected(rejectProperty(form({ propertyId: "property", notes: "no" })));
  assert.equal(state.calls.length, 0);
  state = setup();
  await redirected(rejectProperty(form({ propertyId: "property", notes: "Needs corrections" })));
  assert.equal(state.calls[0].path, "rpc/record_listing_review");
  assert.deepEqual(JSON.parse(state.calls[0].body), {
    p_action: "property_rejected", p_target_id: "property", p_notes: "Needs corrections",
  });
  assert.equal(state.calls.length, 1);
});

test("provider verification uses the atomic review operation", async () => {
  const state = setup();
  await redirected(verifyProvider(form({ providerId: "owner", notes: "Reviewed" })));
  assert.equal(state.calls[0].path, "rpc/record_listing_review");
  assert.deepEqual(JSON.parse(state.calls[0].body), {
    p_action: "provider_verified", p_target_id: "owner", p_notes: "Reviewed",
  });
  assert.equal(state.calls.length, 1);
});

test("an uncertain review response directs the admin to check the outcome before retrying", async () => {
  for (const [action, values, expected] of [
    [approveProperty, { propertyId: "property" }, /could not confirm.*check/i],
    [rejectProperty, { propertyId: "property", notes: "Needs corrections" }, /could not confirm.*check/i],
    [verifyProvider, { providerId: "owner" }, /could not confirm.*check/i],
  ]) {
    const state = setup();
    const secret = state.secret;
    state.secret = async (path, options) => {
      if (path === "rpc/record_listing_review") throw new Error("response unavailable");
      return secret(path, options);
    };
    const originalError = console.error;
    console.error = () => {};
    try {
      await assert.rejects(action(form(values)), (error) => {
        assert.match(decodeURIComponent(error.message.replaceAll("+", " ")), expected);
        assert.match(error.message, /REDIRECT:\/admin\/reviews\?error=/);
        return true;
      });
    } finally {
      console.error = originalError;
    }
  }
});

test("details rejection never publishes; approval publishes only after photo processing", async () => {
  let state = setup();
  await redirected(reviewPropertyDetails(form({ submissionId: "submission", decision: "rejected", notes: "Needs corrections" })));
  assert.deepEqual(state.calls.map((call) => call.path), ["rpc/review_property_details"]);
  assert.equal(state.copies.length, 0);
  assert.equal(JSON.parse(state.calls[0].body).p_decision, "rejected");

  state = setup();
  await assert.rejects(reviewPropertyDetails(form({ submissionId: "submission", decision: "approved" })), (error) => {
    const url = new URL(error.message.replace("REDIRECT:", ""), "https://example.test");
    assert.match(url.searchParams.get("message"), /approved and published/i);
    return true;
  });

  assert.equal(state.calls[0].path, "rpc/review_property_details");
  assert.match(state.calls[1].path, /status=eq\.approved/);
  assert.equal(state.copies.length, 1);
  assert.equal(state.calls[2].path, "rpc/finish_property_detail_photo_publication");
  assert.equal(state.calls[3].path, "rpc/publish_approved_property_details");
  assert.deepEqual(JSON.parse(state.calls[3].body), { p_submission_id: "submission", p_notes: "" });
  assert.ok(state.calls.every((call) => !call.path.startsWith("properties?")));
});

test("publication failure remains visible and permits retrying an approved submission", async () => {
  const state = setup();
  const secret = state.secret;
  state.secret = async (path, options) => {
    if (path === "rpc/publish_approved_property_details") throw new Error("not ready");
    return secret(path, options);
  };
  const originalError = console.error;
  console.error = () => {};
  try {
    await assert.rejects(reviewPropertyDetails(form({
      submissionId: "submission", decision: "approved",
      reviewPropertyId: "11111111-1111-4111-8111-111111111111",
    })), (error) => {
      const url = new URL(error.message.replace("REDIRECT:", ""), "https://example.test");
      assert.match(url.searchParams.get("error"), /approved.*publication could not be confirmed/i);
      assert.equal(url.searchParams.get("record"), "submission");
      return true;
    });

  } finally { console.error = originalError; }
});

test("explains missing listing description or photos when publication is blocked", async () => {
  const state = setup();
  const secret = state.secret;
  state.secret = async (path, options) => {
    if (path === "rpc/publish_approved_property_details") {
      throw new Error('Supabase server request failed with status 400: {"code":"P0001","message":"The listing needs a description of at least 20 characters and a photo."}');
    }
    return secret(path, options);
  };
  const originalError = console.error;
  console.error = () => {};
  try {
    await assert.rejects(reviewPropertyDetails(form({
      submissionId: "submission", decision: "retry_photos",
    })), (error) => {
      const url = new URL(error.message.replace("REDIRECT:", ""), "https://example.test");
      assert.match(url.searchParams.get("error"), /description of at least 20 characters and a photo/i);
      assert.match(url.searchParams.get("error"), /landlord/i);
      return true;
    });
  } finally { console.error = originalError; }
});

test("missing publication migration is reported explicitly", async () => {
  const state = setup();
  const secret = state.secret;
  state.secret = async (path, options) => {
    if (path === "rpc/publish_approved_property_details") {
      throw new Error('{"code":"PGRST202","message":"publish_approved_property_details not found"}');
    }
    return secret(path, options);
  };
  const originalError = console.error;
  console.error = () => {};
  try {
    await assert.rejects(reviewPropertyDetails(form({
      submissionId: "submission", decision: "approved",
    })), (error) => {
      const url = new URL(error.message.replace("REDIRECT:", ""), "https://example.test");
      assert.match(url.searchParams.get("error"), /publication database update is not configured/i);
      return true;
    });
  } finally { console.error = originalError; }
});

test("retry publishes an already approved submission without reviewing it twice", async () => {
  const state = setup();
  await assert.rejects(reviewPropertyDetails(form({
    submissionId: "submission", decision: "retry_photos",
  })), (error) => {
    const url = new URL(error.message.replace("REDIRECT:", ""), "https://example.test");
    assert.match(url.searchParams.get("message"), /approved and published/i);
    return true;
  });
  assert.ok(state.calls.every((call) => call.path !== "rpc/review_property_details"));
  assert.equal(state.calls.at(-1).path, "rpc/publish_approved_property_details");
});

test("requesting detail corrections requires feedback and does not publish", async () => {
  let state = setup();
  await redirected(reviewPropertyDetails(form({ submissionId: "submission", decision: "changes_requested", notes: "no" })));
  assert.equal(state.calls.length, 0);

  state = setup();
  await redirected(reviewPropertyDetails(form({ submissionId: "submission", decision: "changes_requested", notes: "Correct the room information" })));
  assert.equal(state.calls.length, 1);
  assert.equal(state.calls[0].path, "rpc/review_property_details");
  assert.equal(JSON.parse(state.calls[0].body).p_decision, "changes_requested");
  assert.equal(JSON.parse(state.calls[0].body).p_notes, "Correct the room information");
  assert.equal(state.copies.length, 0);
});

test("failed photo publication returns to the approved submission for retry", async () => {
  const state = setup();
  state.photoCopyFails = true;
  const propertyId = "11111111-1111-4111-8111-111111111111";
  const originalError = console.error;
  console.error = () => {};
  try {
    await assert.rejects(reviewPropertyDetails(form({
      submissionId: "submission", decision: "approved",
      detailStatus: "pending_review", detailOffset: "25", reviewPropertyId: propertyId,
    })), (error) => {
      const url = new URL(error.message.replace("REDIRECT:", ""), "https://example.test");
      assert.match(url.searchParams.get("error"), /photo publication is incomplete/i);
      assert.equal(url.searchParams.get("detailStatus"), "approved");
      assert.equal(url.searchParams.get("propertyId"), propertyId);
      assert.equal(url.searchParams.get("record"), "submission");
      assert.equal(url.searchParams.get("detailOffset"), null);
      return true;
    });
  } finally {
    console.error = originalError;
  }
});
