import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import test from "node:test";
import ts from "typescript";

const mocks = {
  "server-only": "",
  "@/lib/supabase/authenticated-rest": "export async function supabaseAuthenticatedRest() { throw new Error('Unexpected authenticated request'); }",
  "@/lib/supabase/public-rest": `
    export async function supabasePublicRest(path, options) {
      globalThis.publicationTest.calls.push({path, options});
      if (path.startsWith('properties?')) {
        return globalThis.publicationTest.rows.filter(row =>
          (!path.includes('publication_status=eq.published') || row.publication_status === 'published') &&
          (!path.includes('verification_status=eq.verified') || row.verification_status === 'verified'));
      }
      if (path === 'rpc/get_public_room_inventory_summary') return [];
      throw new Error('Unexpected request: ' + path);
    }
  `,
  "@/lib/data/public-property-details": "export async function getApprovedPropertyDetails() { return globalThis.publicationTest.approvedDetails ?? null; }",
  "@/lib/property-images": "export function propertyImagePublicUrl(path) { return path; }",
};

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier in mocks) {
      return { url: `data:text/javascript,${encodeURIComponent(mocks[specifier])}`, shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url.endsWith("/src/lib/data/public-properties.ts")) {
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

const { getPublishedProperties, getPublishedPropertyBySlug } = await import("../src/lib/data/public-properties.ts");

function row(id, publicationStatus, verificationStatus, roomTypes) {
  return {
    id, slug: id, name: id, area: "Area", description: "", distance_label: null,
    publication_status: publicationStatus, verification_status: verificationStatus,
    universities: null, room_types: roomTypes, property_images: [], property_amenities: [],
  };
}

test("public discovery requests only published verified listings and excludes those without room types", async () => {
  const room = { id: "room-type", name: "Room", annual_rent: 100, property_fees: [] };
  globalThis.publicationTest = {
    calls: [],
    rows: [
      row("public", "published", "verified", [room]),
      row("draft", "draft", "verified", [room]),
      row("unverified", "published", "unverified", [room]),
      row("no-room-type", "published", "verified", []),
    ],
  };
  const result = await getPublishedProperties();
  assert.equal(result.status, "available");
  assert.deepEqual(result.properties.map((property) => property.id), ["public"]);
  const query = globalThis.publicationTest.calls[0].path;
  assert.match(query, /publication_status=eq\.published/);
  assert.match(query, /verification_status=eq\.verified/);
  assert.match(query, /order=published_at\.desc/);
  assert.equal(globalThis.publicationTest.calls[0].options.cache, "no-store");
});

test("the published listing description is not replaced by an older approved-details description", async () => {
  const room = { id: "room-type", name: "Room", annual_rent: 100, property_fees: [] };
  const property = row("public", "published", "verified", [room]);
  property.description = "Corrected listing description approved for publication.";
  globalThis.publicationTest = {
    calls: [],
    rows: [property],
    approvedDetails: {
      description: "Older details description",
      facility_notes: "",
      utility_details: "",
      security_details: "",
      connectivity_details: "",
    },
  };

  const result = await getPublishedPropertyBySlug("public");
  assert.equal(result.description, property.description);
});
