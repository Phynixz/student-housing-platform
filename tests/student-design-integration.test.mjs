import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { test } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

const properties = [
  { id: "one", name: "Oak House", university: "Campus A", area: "North", annualRent: 400000, facilities: ["Study room"], utilities: ["Water supply"], roomTypes: [{ name: "Private", annualRent: 400000, fees: [{ required: true, amount: 50000 }] }], availableRooms: 1 },
  { id: "two", name: "Palm House", university: "Campus A", area: "South", annualRent: 250000, facilities: ["Water supply"], roomTypes: [{ name: "Shared", annualRent: 250000, fees: [] }, { name: "Private", annualRent: 490000, fees: [{ required: true, amount: 20000 }] }], availableRooms: 0 },
  { id: "three", name: "Oak Hall", university: "Campus B", area: "North", annualRent: 300000, roomTypes: [{ name: "Private", annualRent: 300000, fees: [] }], availableRooms: 1 },
];
const reactUrl = import.meta.resolve("react");
const mocks = {
  "next/link": `import {createElement} from "${reactUrl}"; export default function Link({href,children,...props}) { return createElement("a",{href,...props},children); }`,
  "@/lib/data/public-properties": `export async function getPublishedProperties() { return {status:"available",properties:${JSON.stringify(properties)}}; }`,
  "@/lib/data/account": "let role = null; export function setRole(value) { role = value; } export async function getCurrentAccount() { return role ? {user:{user_metadata:{}},profile:{role,full_name:'Test User'}} : {user:null,profile:null}; }",
  "@/app/auth/actions": "export async function signOut() {}",
  "@/lib/data/universities": "export async function getUniversities() { return []; }",
  "@/lib/data/student-saved-properties": "export async function getStudentSavedPropertyIds() { return new Set(); }",
  "@/lib/pricing/annual-accommodation-cost": `export function getAnnualAccommodationCost(room) { const requiredFees = room.fees.filter((fee) => fee.required); const optionalFees = room.fees.filter((fee) => !fee.required); return { requiredFees, optionalFees, total: room.annualRent + requiredFees.reduce((sum, fee) => sum + fee.amount, 0) }; }`,
  "@/components/property/PropertyCard": `import {createElement} from "${reactUrl}"; export default function PropertyCard({property}) { return createElement("article",null,property.name); }`,
  "@/components/explore/ExploreFilters": `export { default } from "${new URL("../src/components/explore/ExploreFilters.tsx", import.meta.url)}";`,
  "@/components/explore/FacilityPicker": `export { default } from "${new URL("../src/components/explore/FacilityPicker.tsx", import.meta.url)}";`,
  "@/components/forms/UniversitySearchSelect": "export default function UniversitySearchSelect() { return null; }",
  "@/components/property/InventoryUnavailable": "export default function InventoryUnavailable() { return null; }",
  "@/components/layout/CurrentYear": "export default function CurrentYear() { return 2026; }",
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
          compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2017 },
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
  assert.match(html, /verified physical-room capacity for the open booking period/);
  assert.match(html, /href="\/support"/);
  assert.doesNotMatch(html, /last confirmed/);
});

test("footer preserves the provider entry point", () => {
  assert.match(renderToStaticMarkup(StudentSiteFooter({})), /href="\/list-property"/);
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
  assert.match(html, /<input[^>]*name="location"[^>]*value="Oak"/);
  assert.match(html, /1 of 3 published residence/);
});

test("discovery applies the required annual total and room-type filters to the same room type", async () => {
  const html = renderToStaticMarkup(await ExploreContent({
    searchParams: Promise.resolve({ budget: "500000", roomType: "Private" }),
  }));
  assert.match(html, /Oak House/);
  assert.match(html, /Oak Hall/);
  assert.doesNotMatch(html, /Palm House/);
});

test("discovery filters by a published facility with the active selection visible", async () => {
  const html = renderToStaticMarkup(await ExploreContent({
    searchParams: Promise.resolve({ facility: "Study room" }),
  }));
  assert.match(html, /Oak House/);
  assert.doesNotMatch(html, /Palm House|Oak Hall/);
  assert.match(html, /Remove Study room filter/);
});

test("discovery requires all selected facilities and removes one facility at a time", async () => {
  const html = renderToStaticMarkup(await ExploreContent({
    searchParams: Promise.resolve({ facility: ["Water supply", "Study room", " study ROOM ", ""], sort: "rent-low" }),
  }));

  assert.match(html, /Oak House/);
  assert.doesNotMatch(html, /Palm House|Oak Hall/);
  assert.match(html, /<button[^>]*aria-haspopup="dialog"[^>]*>.*?Facilities.*?2 selected/);
  assert.match(html, /<dialog\b(?![^>]*\sopen=)/);
  const checkedFacilities = [...html.matchAll(/<input(?=[^>]*name="facility")(?=[^>]*checked="")(?=[^>]*value="([^"]+)")[^>]*>/g)];
  assert.deepEqual(checkedFacilities.map((match) => match[1]), ["Study room", "Water supply"]);

  const removalLink = html.match(/href="([^"]+)" aria-label="Remove Water supply filter"/)?.[1];
  assert.ok(removalLink, "The selected facility has its own removal link");
  const query = new URL(removalLink.replaceAll("&amp;", "&"), "http://localhost").searchParams;
  assert.deepEqual(query.getAll("facility"), ["Study room"]);
  assert.equal(query.get("sort"), "rent-low");
});

test("room selection carries the exact physical room without putting a session in the URL", () => {
  const html = renderToStaticMarkup(
    PhysicalRoomSelection({
      propertyId: "property-1",
      propertyName: "Oak House",
      propertySlug: "oak-house",
      universityId: "university-1",
      sessionId: "session-1",
      selectedRoomId: "room-17",
      inBooking: true,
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
  const bookingLink = html.match(/href="(\/book\?step=student[^"]+)"/)?.[1];
  assert.ok(bookingLink, "The room card offers a booking link");
  assert.match(html, /<article[^>]*class="[^"]*\brelative\b/, "The room card establishes the clickable area");
  assert.match(html, /<a[^>]*class="[^"]*after:absolute[^\"]*after:inset-0/, "The booking link covers the card");
  assert.match(html, /<details[^>]*class="[^"]*relative[^\"]*z-\[2\]/, "Fee details stay usable above the card link");
  const booking = new URL(bookingLink.replaceAll("&amp;", "&"), "http://localhost");
  assert.equal(booking.searchParams.get("step"), "student");
  assert.equal(booking.searchParams.get("sessionId"), null);
  assert.equal(booking.searchParams.get("universityId"), "university-1");
  assert.equal(booking.searchParams.get("propertyId"), "property-1");
  assert.equal(booking.searchParams.get("physicalRoomId"), "room-17");
  const filterLink = html.match(/href="(\/book\?[^"]*arrangement=shared[^"]*)"/)?.[1];
  assert.ok(filterLink, "Room filters stay in the booking flow");
  const filter = new URL(filterLink.replaceAll("&amp;", "&"), "http://localhost");
  assert.equal(filter.searchParams.get("step"), "roomType");
  assert.equal(filter.searchParams.get("sessionId"), null);
  assert.match(html, /Room 17/);
  assert.match(html, /Shared/);
  assert.match(html, /1 of 2 places/);
  assert.match(html, /Self Contained/);
});

test("signed-out mobile headers use direct sign-in instead of a generic account menu", async () => {
  setRole(null);
  const html = renderToStaticMarkup(await StudentHeaderAccountControls());
  assert.match(html, /href="\/login"[^>]*>Sign in<\/a>/);
  assert.doesNotMatch(html, /<summary[^>]*>\s*Account\s*<\/summary>/);
});
