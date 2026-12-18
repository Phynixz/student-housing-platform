import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { test } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

const roomType = {
  id: "type", name: "Suite", annualRent: 100000, totalRooms: 1,
  availableRooms: 1, unavailableRooms: 0, capacity: 2, availability: "limited",
  fees: [{ label: "Annual rent", amount: 100000, required: true },
    { label: "Service fee", amount: 5000, required: true },
    { label: "Parking", amount: 3000, required: false }],
};
const property = {
  id: "property", slug: "home", name: "Test home", universityId: "university",
  university: "Test university", area: "Campus", roomType: "Suite", annualRent: 100000,
  totalRooms: 1, availableRooms: 1, unavailableRooms: 0, availability: "limited",
  roomTypes: [roomType], images: [], facilities: [], utilities: [], fees: roomType.fees,
};
const room = {
  property_id: "property", room_id: "physical-room", room_type_id: "type",
  room_code: "A-12", occupancy_arrangement: "shared", max_occupancy: 2,
  available_units: 1, feature_keys: ["self_contained", "furnished"],
};
const session = {
  id: "session", university_id: "university", name: "Test session",
  starts_on: "2027-01-01", ends_on: "2028-01-01",
};
globalThis.testBookingSessions = [session];
const modules = {
  "next/link": 'import {createElement} from "react"; export default function Link({children,href,...props}) { return createElement("a",{href,...props},children); }',
  "next/image": "export default function Image() { return null; }",
  "next/cache": "export async function io() {}",
  "next/navigation": 'export function notFound() { throw new Error("not found"); }',
  "@/lib/data/account": "export async function getCurrentAccount() { return globalThis.testBookingAccount ?? {user:null,profile:null}; }",
  "@/lib/data/public-properties": `export class RoomInventoryUnavailableError extends Error {} export async function getPublishedProperties(sessionId) {globalThis.testPublishedPropertySessionId=sessionId ?? null; return {status:"available",properties:[${JSON.stringify(property)}]}} export async function getPublishedPropertyBySlug() {return ${JSON.stringify(property)}} export async function getAvailablePhysicalRooms(sessionId) {globalThis.testInventorySessionId=sessionId; return globalThis.testPhysicalRooms ?? [${JSON.stringify(room)}]}`,
  "@/lib/data/academic-session-options": `export async function getOpenAcademicSessionOptions() {return {status:"available",sessions:globalThis.testBookingSessions}}`,
  "@/lib/data/universities": 'export async function getUniversities() {return [{id:"university",name:"Test university"}]}',
  "@/lib/pricing/annual-accommodation-cost": "export function getAnnualAccommodationCost(room) {return {requiredFees:room.fees.slice(1).filter(f=>f.required),optionalFees:room.fees.slice(1).filter(f=>!f.required),total:globalThis.testAnnualTotal ?? 105000}}",
  "@/lib/data/student-saved-properties": "export async function isPropertySaved() {return false;}",
  "@/app/auth/actions": "export async function signOutAndContinue() {}",
  "@/components/property/PropertyComparisonControls": "export function ComparePropertyButton() { return null; }",
  "@/components/property/InspectionRequestForm": `import {createElement as h} from "react"; export default function InspectionRequestForm({roomTypes,availabilityUnavailable}) {return h("div", {"data-inspection-available":roomTypes[0]?.availableRooms, "data-inspection-unavailable":String(availabilityUnavailable)});}`,
  "@/components/property/PhysicalRoomSelection": `import {createElement as h} from "react"; export default function PhysicalRoomSelection({rooms,roomTypes,sessionId}) { return h("section",{"data-session":sessionId},rooms.map((room)=>h("article",{key:room.room_id},h("input",{type:"radio",name:"physicalRoomId",value:room.room_id}),h("h2",null,roomTypes.find((type)=>type.id===room.room_type_id)?.name," · ",room.room_code),h("p",null,room.occupancy_arrangement," · ",room.available_units," of ",room.max_occupancy," places"),h("p",null,room.feature_keys.map((feature)=>feature.replaceAll("_"," ")).join(", ")),h("p",null,roomTypes.find((type)=>type.id===room.room_type_id)?.fees.map((fee)=>fee.label).join(", "))))); }`,
};
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "@/lib/booking/automatic-session") {
      return { url: new URL("../src/lib/booking/automatic-session.ts", import.meta.url).href, shortCircuit: true };
    }
    if (specifier === "react" && context.parentURL?.startsWith("data:")) {
      return nextResolve(specifier, { ...context, parentURL: import.meta.url });
    }
    if (specifier in modules) {
      return { url: `data:text/javascript,${encodeURIComponent(modules[specifier])}`, shortCircuit: true };
    }
    if (specifier.startsWith("@/components/")) {
      return { url: "data:text/javascript,export%20default%20function%20Stub()%20%7B%20return%20null%3B%20%7D", shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url.startsWith("file:") && url.endsWith(".tsx")) {
      return { format: "module", shortCircuit: true, source: ts.transpileModule(
        readFileSync(new URL(url), "utf8"),
        { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.ESNext } },
      ).outputText };
    }
    return nextLoad(url, context);
  },
});
const { default: BookingExperienceContent } = await import("../src/components/booking/BookingExperienceContent.tsx");
const { default: PropertyDetailsContent } = await import("../src/components/property/PropertyDetailsContent.tsx");
const render = async (params) => renderToStaticMarkup(await BookingExperienceContent({ searchParams: Promise.resolve(params) }));

test("legacy session URLs bypass the selection step and assign the period automatically", async () => {
  delete globalThis.testPublishedPropertySessionId;
  const sessionPage = await render({ step: "session", propertyId: "property" });
  assert.match(sessionPage, /Test session/);
  assert.match(sessionPage, /A-12/);
  assert.equal(globalThis.testPublishedPropertySessionId, "session");
  assert.doesNotMatch(sessionPage, /Continue to physical rooms/);
  assert.doesNotMatch(sessionPage, /name="sessionId"/);
  assert.doesNotMatch(sessionPage, /Sign in with a student account to see academic sessions/);
  const roomPage = await render({ step: "roomType", propertyId: "property" });
  assert.match(roomPage, /A-12/);
  assert.match(roomPage, /shared/);
  assert.match(roomPage, /self contained/);
  assert.match(roomPage, /furnished/);
  assert.match(roomPage, /1 of 2 places/);
  assert.match(roomPage, /name="physicalRoomId"/);
  assert.match(roomPage, /value="physical-room"/);
  assert.match(roomPage, /Service fee/);
});

test("review asks for sign-in, preserves the room, and omits a session choice from the URL", async () => {
  const html = await render({ step: "review", propertyId: "property", sessionId: "session", physicalRoomId: "physical-room" });
  assert.match(html, /Room A-12/);
  assert.match(html, /Sign in to continue/);
  const next = new URLSearchParams(html.match(/href="\/login\?([^"]+)"/)[1].replaceAll("&amp;", "&")).get("next");
  const journey = new URL(next, "http://localhost");
  assert.equal(journey.searchParams.get("physicalRoomId"), "physical-room");
  assert.equal(journey.searchParams.get("sessionId"), null);
  assert.equal(journey.searchParams.get("propertyId"), "property");
  assert.doesNotMatch(html, /Confirm five-minute room hold/);
});

test("selecting a room opens student details and preserves it through sign-in", async () => {
  const html = await render({ step: "student", universityId: "university", propertyId: "property", physicalRoomId: "physical-room" });
  assert.match(html, /Confirm your student details/);
  assert.match(html, /Room A-12/);
  const next = new URLSearchParams(html.match(/href="\/login\?([^\"]+)"/)[1].replaceAll("&amp;", "&")).get("next");
  const journey = new URL(next, "http://localhost");
  assert.equal(journey.searchParams.get("physicalRoomId"), "physical-room");
  assert.equal(journey.searchParams.get("step"), "student");
});

test("booking summary preserves the kobo in the calculated annual total", async () => {
  globalThis.testAnnualTotal = 105000.5;
  globalThis.testBookingAccount = {
    user: { email: "student@example.test" },
    profile: { role: "student", university_id: "university" },
  };
  try {
    const html = await render({ step: "review", propertyId: "property", sessionId: "session", physicalRoomId: "physical-room", profileConfirmed: "true" });
    assert.match(html, /105,000\.50/);
  } finally {
    delete globalThis.testAnnualTotal;
    delete globalThis.testBookingAccount;
  }
});

test("unknown room never advances to review or a hold", async () => {
  const html = await render({ step: "review", propertyId: "property", sessionId: "session", physicalRoomId: "unknown" });
  assert.match(html, /That physical room is no longer available/);
  assert.doesNotMatch(html, /Sign in to continue|Confirm five-minute room hold/);
});

test("property details expose rent, required and optional fees without claiming a reservation", async () => {
  delete globalThis.testInventorySessionId;
  const html = renderToStaticMarkup(await PropertyDetailsContent({
    params: Promise.resolve({ slug: "home" }),
    searchParams: Promise.resolve({}),
  }));
  assert.match(html, /<details[^>]*open=""/);
  assert.match(html, /Annual rent · required/);
  assert.match(html, /Service fee · required/);
  assert.match(html, /Parking · optional/);
  assert.match(html, /Optional fees are shown separately/);
  assert.match(html, /href="#property-inspection"/);
  assert.match(html, /Inspections are optional/);
  assert.match(html, /a room review is not a reservation/i);
  assert.equal(globalThis.testInventorySessionId, "session");
  assert.doesNotMatch(html, /<select[^>]*name="sessionId"/);
});

test("inspection availability follows the selected booking period's physical rooms", async () => {
  globalThis.testPhysicalRooms = [];
  try {
    const html = renderToStaticMarkup(await PropertyDetailsContent({ params: Promise.resolve({ slug: "home" }), searchParams: Promise.resolve({}) }));
    assert.match(html, /data-inspection-available="0"/);
    assert.match(html, /data-inspection-unavailable="false"/);
    assert.match(html, /No rooms are currently available to select/);
  } finally { delete globalThis.testPhysicalRooms; }
});

test("legacy session parameters cannot override automatic session assignment", async () => {
  const html = await render({ step: "review", propertyId: "property", sessionId: "old-session", physicalRoomId: "physical-room" });
  assert.match(html, /Room A-12/);
  assert.doesNotMatch(html, /booking period has changed/i);
  assert.doesNotMatch(html, /sessionId=old-session/);
});

test("no open period does not show rooms or allow a hold", async () => {
  globalThis.testBookingSessions = [];
  try {
    const details = renderToStaticMarkup(await PropertyDetailsContent({
      params: Promise.resolve({ slug: "home" }),
      searchParams: Promise.resolve({}),
    }));
    assert.match(details, /No academic session is currently open/);
    assert.doesNotMatch(details, /data-session=/);
    const booking = await render({ step: "roomType", propertyId: "property" });
    assert.match(booking, /Rooms are not available to book yet/);
    assert.doesNotMatch(booking, /Confirm five-minute room hold/);
  } finally {
    globalThis.testBookingSessions = [session];
  }
});
