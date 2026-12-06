import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { test } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

const properties = [
  { id: "one", name: "Oak House", university: "Campus A", area: "North", annualRent: 400000, roomTypes: [{ name: "Private" }], availableRooms: 1 },
  { id: "two", name: "Palm House", university: "Campus A", area: "South", annualRent: 600000, roomTypes: [{ name: "Shared" }], availableRooms: 0 },
  { id: "three", name: "Oak Hall", university: "Campus B", area: "North", annualRent: 300000, roomTypes: [{ name: "Private" }], availableRooms: 1 },
];
const reactUrl = import.meta.resolve("react");
const mocks = {
  "next/link": `import {createElement} from "${reactUrl}"; export default function Link({href,children,...props}) { return createElement("a",{href,...props},children); }`,
  "@/lib/data/public-properties": `export async function getPublishedProperties() { return {status:"available",properties:${JSON.stringify(properties)}}; }`,
  "@/lib/data/account": "let role = null; export function setRole(value) { role = value; } export async function getCurrentAccount() { return role ? {user:{user_metadata:{}},profile:{role,full_name:'Test User'}} : {user:null,profile:null}; }",
  "@/app/auth/actions": "export async function signOut() {}",
  "@/lib/data/universities": "export async function getUniversities() { return []; }",
  "@/lib/data/student-saved-properties": "export async function getStudentSavedPropertyIds() { return new Set(); }",
  "@/lib/pricing/annual-accommodation-cost": `export function getAnnualAccommodationCost(room) { const requiredFees = room.fees.filter((fee) => fee.required); return { requiredFees, total: room.annualRent + requiredFees.reduce((sum, fee) => sum + fee.amount, 0) }; }`,
  "@/components/property/PropertyCard": `import {createElement} from "${reactUrl}"; export default function PropertyCard({property}) { return createElement("article",null,property.name); }`,
  "@/components/explore/ExploreFilters": `import {createElement} from "${reactUrl}"; export default function ExploreFilters({location}) { return createElement("span",{"data-search":location}); }`,
  "@/components/property/InventoryUnavailable": "export default function InventoryUnavailable() { return null; }",
};

registerHooks({
  resolve(specifier, context, nextResolve) {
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

const { default: ExploreContent } = await import("../src/components/explore/ExploreContent.tsx");
const { default: PhysicalRoomSelection } = await import("../src/components/property/PhysicalRoomSelection.tsx");
const { default: TrustAndSafety } = await import("../src/components/home/TrustAndSafety.tsx");
const { default: StudentSiteFooter } = await import("../src/components/layout/StudentSiteFooter.tsx");
const { default: StudentHeaderAccountControls } = await import("../src/components/layout/StudentHeaderAccountControls.tsx");
const { setRole } = await import(`data:text/javascript,${encodeURIComponent(mocks["@/lib/data/account"])}`);

test("decision guidance connects inspections, verified room checks and support", () => {
  const html = renderToStaticMarkup(TrustAndSafety());
  assert.match(html, /Inspection is optional/);
  assert.match(html, /academic session to check verified physical-room capacity/);
  assert.match(html, /href="\/support"/);
  assert.doesNotMatch(html, /last confirmed/);
});

test("footer preserves the provider entry point", () => {
  assert.match(renderToStaticMarkup(StudentSiteFooter()), /href="\/list-property"/);
});

test("signed-in accounts retain their role-specific workspace in desktop and mobile menus", async () => {
  for (const [role, destination] of [
    ["student", "/account"],
    ["provider", "/list-property"],
    ["admin", "/admin/reviews"],
  ]) {
    setRole(role);
    const html = renderToStaticMarkup(await StudentHeaderAccountControls());
    assert.equal(html.split(`href="${destination}"`).length - 1, 2);
  }
  setRole(null);
});

test("discovery combines the residence search with the selected institution", async () => {
  const html = renderToStaticMarkup(await ExploreContent({
    searchParams: Promise.resolve({ university: "Campus A", location: "Oak" }),
  }));
  assert.match(html, /Oak House/);
  assert.doesNotMatch(html, /Palm House|Oak Hall/);
  assert.match(html, /data-search="Oak"/);
  assert.match(html, /1 of 3 published residence/);
});

test("discovery retains budget and room-type filters", async () => {
  const html = renderToStaticMarkup(await ExploreContent({
    searchParams: Promise.resolve({ budget: "500000", roomType: "Private" }),
  }));
  assert.match(html, /Oak House/);
  assert.match(html, /Oak Hall/);
  assert.doesNotMatch(html, /Palm House/);
});

test("room selection carries the chosen physical room and session into review", () => {
  const html = renderToStaticMarkup(
    PhysicalRoomSelection({
      propertyId: "property-1",
      propertyName: "Oak House",
      propertySlug: "oak-house",
      universityId: "university-1",
      sessionId: "session-1",
      selectedRoomId: "room-17",
      rooms: [
        {
          property_id: "property-1",
          room_id: "room-17",
          room_type_id: "type-shared",
          room_code: "17",
          occupancy_arrangement: "shared",
          max_occupancy: 2,
          available_units: 1,
          feature_keys: ["self_contained"],
        },
      ],
      roomTypes: [
        {
          id: "type-shared",
          name: "Shared",
          annualRent: 400000,
          totalRooms: 0,
          availableRooms: 0,
          unavailableRooms: 0,
          capacity: null,
          availability: "unavailable",
          fees: [{ label: "Service fee", amount: 25000, required: true }],
          availabilityUpdatedAt: "",
        },
      ],
    }),
  );
  assert.match(html, /name="sessionId" value="session-1"/);
  assert.match(html, /name="universityId" value="university-1"/);
  assert.match(html, /name="propertyId" value="property-1"/);
  assert.match(html, /<input type="radio"[^>]*name="physicalRoomId"[^>]*checked=""[^>]*value="room-17"/);
  assert.match(html, /Room 17/);
  assert.match(html, /Shared/);
  assert.match(html, /1 of 2 places/);
  assert.match(html, /Self Contained/);
});
