import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "react-dom") {
      return {
        url: "data:text/javascript,export function useFormStatus() { return globalThis.submitButtonStatus; }",
        shortCircuit: true,
      };
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url.endsWith("/src/components/ui/ActionSubmitButton.tsx")) {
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

const { default: Button } = await import("../src/components/ui/ActionSubmitButton.tsx");
const render = (value) => renderToStaticMarkup(createElement(Button, {
  name: "decision", value, pendingText: `Loading ${value}`, className: "",
}, value));

test("only the chosen decision shows loading while all decisions are disabled", () => {
  const data = new FormData();
  data.set("decision", "approved");
  globalThis.submitButtonStatus = { pending: true, data };
  assert.match(render("approved"), /Loading approved/);
  assert.doesNotMatch(render("rejected"), /Loading rejected/);
  assert.match(render("rejected"), /disabled=""/);
  assert.doesNotMatch(render("rejected"), /aria-busy/);
});

test("single-action buttons still display their pending state", () => {
  globalThis.submitButtonStatus = { pending: true, data: new FormData() };
  const html = renderToStaticMarkup(createElement(Button, {
    pendingText: "Saving", className: "",
  }, "Save"));
  assert.match(html, /Saving/);
});
