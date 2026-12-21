import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import test from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

const reactUrl = import.meta.resolve("react");
const mocks = {
  "next/navigation": "export function useSearchParams(){return new URLSearchParams({record:'fixture'})}",
  "next/link": `import {createElement} from "${reactUrl}"; export default function Link({href,children,...props}) { return createElement("a",{href,...props},children); }`,
  "next/image": `import {createElement} from "${reactUrl}"; export default function Image({alt}) { return createElement("span",null,alt); }`,
  "@/app/admin/reviews/actions": "export async function approveProperty() {} export async function rejectProperty() {} export async function reviewPropertyDetails() {} export async function verifyProvider() {} export async function verifyProviderForSubmission() {}",
  "@/components/ui/ActionSubmitButton": `import {createElement} from "${reactUrl}"; export default function Button({children,disabled}) { return createElement("button",{disabled},children); }`,
  "@/lib/data/admin": "export async function getPendingPropertyReviews() { return globalThis.adminTestPendingProperties ?? []; } export async function getPendingProviderVerifications() { return []; } export async function getListingDetailStatuses(ids) { return new Map(ids.map(id => [id, globalThis.adminTestListingDetails ?? null])); } export async function requireAdmin() {}",
  "@/lib/data/property-details": "export const ADMIN_PROPERTY_DETAIL_PAGE_SIZE = 20; export async function getAdminPropertyDetailSubmissions() { return {status:'available',submissions:[globalThis.adminTestSubmission],hasMore:false}; }",
  "@/lib/data/amenities": "export async function getAmenities() { return []; }",
  "@/lib/property-images": "export function adminPropertyImageUrl(path) { return path; }",
  "@/lib/supabase/secret-rest": "export function isSupabaseSecretKeyConfigured() { return true; }",
  "@/components/admin/AdminDataUnavailable": "export default function AdminDataUnavailable() { return null; }",
};

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (["AdminPageHeading", "AdminActionFeedback", "AdminRecordTable", "AdminStatus", "AdminPropertyEvidence", "AdminProposalRooms"].some((component) => specifier === "@/components/admin/" + component)) {
      return { url: new URL("../src/" + specifier.slice(2) + ".tsx", import.meta.url).href, shortCircuit: true };
    }
    if (specifier === "@/lib/provider/listing-progress") {
      return { url: new URL("../src/lib/provider/listing-progress.ts", import.meta.url).href, shortCircuit: true };
    }
    if (specifier === "@/lib/admin/room-numbers") {
      return { url: new URL("../src/lib/admin/room-numbers.ts", import.meta.url).href, shortCircuit: true };
    }
    if (specifier in mocks) {
      return { url: `data:text/javascript,${encodeURIComponent(mocks[specifier])}`, shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url.startsWith("file:") && url.endsWith(".tsx")) {
      return {
        format: "module",
        shortCircuit: true,
        source: ts.transpileModule(readFileSync(new URL(url), "utf8"), {
          compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.ESNext },
        }).outputText,
      };
    }
    return nextLoad(url, context);
  },
});

const { default: AdminReviewContent } = await import("../src/components/admin/AdminReviewContent.tsx");

async function renderReview(publicationStatus, verificationStatus, params = { queue: "property-details", record: "submission" }) {
  globalThis.adminTestSubmission = {
    id: "submission", property_id: "property", provider_id: "owner", status: "approved", photos_published_at: "2026-01-01",
    submitted_at: "2026-01-01", description: "", facility_notes: "",
    security_details: "", utility_details: "", connectivity_details: "",
    proposed_room_type_name: "", reported_physical_room_count: null,
    proposed_annual_rent: null, proposed_required_fees: [], amenity_ids: [],
    photo_paths: [], review_events: [], feedback: null,
    properties: {
      id: "property", name: "Test property", area: "Test area",
      publication_status: publicationStatus, verification_status: verificationStatus,
      providers: { display_name: "Test provider", verification_status: "verified" },
    },
  };
  return renderToStaticMarkup(await AdminReviewContent({ searchParams: Promise.resolve(params) }));
}

test("approved property details do not imply a draft listing is public", async () => {
  const html = await renderReview("draft", "unverified");
  assert.match(html, /Listing status:.*draft/i);
  assert.match(html, /Property verification:.*unverified/i);
  assert.match(html, /Not public/);
  assert.match(html, /Publish approved listing/);
  assert.match(html, /href="\/admin\/inventory\?propertyId=property#rooms"/);
});

test("review offers landlord verification inside the property decision", async () => {
  await renderReview("draft", "unverified");
  globalThis.adminTestSubmission.properties.providers.verification_status = "pending";
  const html = renderToStaticMarkup(await AdminReviewContent({ searchParams: Promise.resolve({ queue: "property-details", record: "submission" }) }));
  assert.match(html, /confirm the landlord account/i);
  assert.match(html, /Verify landlord/);
  assert.match(html, /<button disabled="">Publish approved listing<\/button>/);
});

test("property review shows individual proposed rooms and controls before approval", async () => {
  await renderReview("draft", "unverified");
  globalThis.adminTestSubmission.status = "pending_review";
  globalThis.adminTestSubmission.proposed_room_ranges = [{ prefix: "A", start: 1, end: 2, width: 2 }];
  const html = renderToStaticMarkup(await AdminReviewContent({ searchParams: Promise.resolve({ queue: "property-details", record: "submission" }) }));
  assert.match(html, /Rooms for this property/);
  assert.match(html, /name="roomCode"[^>]*value="A01"/);
  assert.match(html, /name="roomCode"[^>]*value="A02"/);
  assert.match(html, /Add a room/);
  assert.match(html, /Remove room A01/);
  assert.match(html, /Approve details/i);
  assert.doesNotMatch(html, /Publish approved listing|name="roomCapacity"|Approve and publish/i);
});

test("review opens property submissions by default", async () => {
  await renderReview("draft", "unverified");
  const html = renderToStaticMarkup(await AdminReviewContent({ searchParams: Promise.resolve({}) }));
  assert.match(html, /Property submissions/);
  assert.match(html, /review photos, pricing and the landlord/i);
});

test("only published and verified listings are shown as public", async () => {
  const published = await renderReview("published", "verified");
  assert.match(published, /Published and verified/);
  assert.doesNotMatch(published, /Publish approved listing/);
  assert.match(await renderReview("published", "pending"), /Not public/);
});

test("warns before reviewing a listing without a public room type", async () => {
  globalThis.adminTestPendingProperties = [{
    id: "pending", name: "Pending property", area: "Test area",
    description: "", providers: { id: "owner", display_name: "Owner",
      provider_type: "landlord", verification_status: "verified" },
    universities: null, property_images: [], room_types: [],
  }];
  try {
    const html = await renderReview("draft", "unverified", { queue: "properties", record: "pending" });
    assert.match(html, /no room type.*not appear on the public site/i);
    assert.match(html, /appears on the public site only when it has a room type/i);
    globalThis.adminTestPendingProperties[0].room_types = [{ id: "room-type" }];
    assert.doesNotMatch(await renderReview("draft", "unverified", { queue: "properties", record: "pending" }), /no room type.*not appear on the public site/i);
  } finally {
    globalThis.adminTestPendingProperties = [];
  }
});

test("listing queue shows current issues and opens only the selected record for review", async () => {
  globalThis.adminTestPendingProperties = [{
    id: "listing", name: "Cedar House", area: "Yaba", description: "Listing evidence for the hostel", updated_at: "2026-12-01",
    providers: { id: "provider", display_name: "Cedar Housing", provider_type: "landlord", verification_status: "pending" },
    universities: { name: "University of Lagos" }, property_images: [], room_types: [],
    property_amenities: [{ amenities: { name: "Backup generator", category: "utilities" } }, { amenities: { name: "Wi-Fi", category: "connectivity" } }],
  }];
  try {
    const html = await renderReview("draft", "unverified", { queue: "properties" });
    assert.match(html, /<table aria-label="Listing submissions"/);
    assert.match(html, /Cedar House.*Yaba.*University of Lagos.*Cedar Housing/);
    assert.match(html, /Provider verification, No room types, No photos/);
    assert.match(html, /aria-label="Inspect Cedar House"/);
    assert.doesNotMatch(html, /Listing evidence/);
    const review = await renderReview("draft", "unverified", { queue: "properties", record: "listing" });
    assert.match(review, /Back to queue/);
    assert.match(review, /Listing evidence/);
    assert.match(review, /Amenities and features.*connectivity.*Wi-Fi.*utilities.*Backup generator/);
    assert.match(review, /View detail submissions/);
    assert.match(review, /Approve and publish/);
  } finally {
    globalThis.adminTestPendingProperties = [];
  }
});

test("listing review treats descriptions as optional but requires a photo", async () => {
  globalThis.adminTestPendingProperties = [{
    id: "listing", name: "Incomplete hostel", area: "Yaba", description: "Short",
    providers: { id: "provider", display_name: "Owner", provider_type: "landlord", verification_status: "verified" },
    universities: null, property_images: [], room_types: [{ id: "type" }],
  }];
  try {
    const queue = await renderReview("draft", "unverified", { queue: "properties" });
    assert.doesNotMatch(queue, /description.*20 characters/i);
    assert.match(queue, /no photos/i);
    const review = await renderReview("draft", "unverified", { queue: "properties", record: "listing" });
    assert.match(review, /<button disabled="">Approve and publish<\/button>/);
    assert.doesNotMatch(review, /description.*20 characters/i);
    assert.match(review, /at least one.*photo/i);
  } finally {
    globalThis.adminTestPendingProperties = [];
  }
});

test("listing review blocks publication while submitted details await review", async () => {
  globalThis.adminTestPendingProperties = [{
    id: "listing", name: "Pending hostel", area: "Yaba", description: "A sufficiently detailed property description.",
    providers: { id: "provider", display_name: "Owner", provider_type: "landlord", verification_status: "verified" },
    universities: null, property_images: [{ id: "photo" }], room_types: [{ id: "type" }],
  }];
  globalThis.adminTestListingDetails = { status: "pending_review", photo_paths: [], photos_published_at: null };
  try {
    const review = await renderReview("draft", "unverified", { queue: "properties", record: "listing" });
    assert.match(review, /approve the property details/i);
    assert.match(review, /<button disabled="">Approve and publish<\/button>/);
  } finally {
    globalThis.adminTestPendingProperties = [];
    globalThis.adminTestListingDetails = null;
  }
});
