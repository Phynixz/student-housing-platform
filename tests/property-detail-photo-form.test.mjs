import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import test from "node:test";
import ts from "typescript";

const reactMock = `
  export function useActionState() { return [{error:null}, () => {}]; }
  export function useState(initial) {
    return [initial, value => { globalThis.photoFormError = value; }];
  }
`;

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "react" && context.parentURL?.endsWith("/ActionStateForm.tsx")) {
      return { url: `data:text/javascript,${encodeURIComponent(reactMock)}`, shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url.endsWith("/ActionStateForm.tsx")) {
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

const { default: ActionStateForm } = await import("../src/components/provider/ActionStateForm.tsx");

function submit({ busy = false, selected = 0, guard = true } = {}) {
  globalThis.photoFormError = null;
  const form = ActionStateForm({ action: async () => ({ error: null }), preventPendingPhotoChanges: guard });
  let prevented = false;
  form.props.onSubmit({
    preventDefault() { prevented = true; },
    currentTarget: {
      querySelector(selector) {
        if (selector === "#property-photos[aria-busy=true]") return busy ? {} : null;
        if (selector === "#property-photos input[type=file]") return { files: { length: selected } };
        throw new Error(`Unexpected selector: ${selector}`);
      },
    },
  });
  return { prevented, error: globalThis.photoFormError };
}

test("details cannot be saved or submitted while photo changes are in progress", () => {
  const result = submit({ busy: true });
  assert.equal(result.prevented, true);
  assert.match(result.error, /wait.*photo/i);
});

test("details cannot be submitted with selected photos that have not been uploaded", () => {
  const result = submit({ selected: 2 });
  assert.equal(result.prevented, true);
  assert.match(result.error, /upload.*clear/i);
});

test("completed photo changes and other forms can submit", () => {
  assert.equal(submit().prevented, false);
  assert.equal(submit({ busy: true, guard: false }).prevented, false);
});
