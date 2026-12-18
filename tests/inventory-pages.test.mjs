import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

const file = (path) => pathToFileURL(resolve(path)).href;
const modules = {
  "next/link": "export default function Link({children}) { return children; }",
  "next/image": "export default function Image() { return null; }",
  "next/server": "export async function connection() {}",
  "@/lib/data/public-properties": 'export class RoomInventoryUnavailableError extends Error {} export async function getPublishedProperties() { return {status:"inventory_unavailable"}; } export async function getAvailablePhysicalRooms() { return []; }',
  "@/lib/data/account": "export async function getCurrentAccount() { return {user:null,profile:null}; }",
  "@/lib/data/universities": "export async function getUniversities() { return []; }",
  "@/lib/data/student-saved-properties": "export async function getStudentSavedPropertyIds() { return new Set(); }",
  "@/lib/data/academic-session-options": "export async function getOpenAcademicSessionOptions() { return {status:'sign_in_required'}; }",
  "@/lib/pricing/annual-accommodation-cost": "export function getAnnualAccommodationCost() { return {}; }",
  "@/app/properties/inspection-actions": "export async function requestInspection() {}",
  "@/app/auth/actions": "export async function signOutAndContinue() {}",
};
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "@/lib/booking/automatic-session") {
      return nextResolve(file("src/lib/booking/automatic-session.ts"), context);
    }
    if (specifier === "@/components/property/InventoryUnavailable") {
      return nextResolve(file("src/components/property/InventoryUnavailable.tsx"), context);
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

const { default: FeaturedProperties } = await import("../src/components/home/FeaturedProperties.tsx");
const { default: ExploreContent } = await import("../src/components/explore/ExploreContent.tsx");
const { default: BookingExperienceContent } = await import("../src/components/booking/BookingExperienceContent.tsx");
const { default: InspectionRequestForm } = await import("../src/components/property/InspectionRequestForm.tsx");

for (const [page, render] of [
  ["homepage", () => FeaturedProperties()],
  ["explore", () => ExploreContent({ searchParams: Promise.resolve({}) })],
  ["booking", () => BookingExperienceContent({ searchParams: Promise.resolve({}) })],
]) {
  test(`${page} displays the inventory-unavailable state without invented counts`, async () => {
    const html = renderToStaticMarkup(await render());
    assert.match(html, /Room availability is temporarily unavailable/);
    assert.match(html, /No availability\s+or room holds can be confirmed/);
    assert.doesNotMatch(html, /No verified rooms|0 rooms available/);
  });
}

test("legacy inspection counts do not claim that a property is full", () => {
  const html = renderToStaticMarkup(createElement(InspectionRequestForm, {
    propertyId: "property",
    propertySlug: "property",
    propertyName: "Property",
    roomTypes: [{ id: "room", name: "Room", annualRent: 100, availableRooms: 0 }],
  }));
  assert.match(html, /No rooms available to inspect right now/);
  assert.match(html, /does not necessarily mean the residence is full/);
  assert.doesNotMatch(html, /No rooms are currently available|fully occupied/);
});
