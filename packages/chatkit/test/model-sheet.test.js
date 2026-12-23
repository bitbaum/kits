// The model button, the model sheet and the way on under a failed turn:
// what a product offering "bring your own key" or an allowance used to build
// for itself (Heidi, 2026-11-26).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  ChatMessage,
  ChatTurnError,
  ModelChip,
  ModelSheet,
  ModelNudge,
  ModelPicker,
  modelChoiceFields,
  modelChoiceStore,
  DEFAULT_MODEL_SHEET_LABELS,
  chatTurnFailure,
} from "../dist/react/index.js";

const vendors = [
  {
    id: "openrouter",
    label: "OpenRouter",
    keyUrl: "https://openrouter.ai/keys",
    keyHint: "sk-or-…",
    modelExample: "vendor/model",
  },
  { id: "groq", label: "Groq", keyUrl: "https://console.groq.com/keys" },
];
const sheet = (props) =>
  renderToStaticMarkup(
    h(ModelSheet, {
      open: true,
      onClose() {},
      vendors,
      current: null,
      check: async () => ({ ok: false }),
      onSave() {},
      onClear() {},
      ...props,
    }),
  );

test("the model button is there without a key, says whose model answers, and names the reader's own", () => {
  const free = renderToStaticMarkup(h(ModelChip, { model: null, label: "Model", onOpen() {} }));
  assert.match(free, /<button[^>]*data-model-chip="free"/);
  assert.match(free, />Model</);
  const own = renderToStaticMarkup(
    h(ModelChip, { model: "vendor/strong-one", label: "Model", onOpen() {} }),
  );
  assert.match(own, /data-model-chip="own"/);
  assert.match(own, /aria-label="Model: vendor\/strong-one"/);
  assert.match(own, /class="ck-model-dot"/);
});

test("the sheet lists the product's vendors, links where to get a key, and names the free models", () => {
  const html = sheet({ freeModels: ["free/one", "free/two"] });
  assert.match(html, /<dialog[^>]*class="ck-sheet"[^>]*aria-label="Connect your own model"/);
  // Every company is in sight, as one choice: never a drop-down.
  assert.equal(html.includes("<select"), false);
  assert.match(html, /type="radio"[^>]*value="openrouter"[^>]*\/><span>OpenRouter<\/span>/);
  assert.match(html, /type="radio"[^>]*value="groq"[^>]*\/><span>Groq<\/span>/);
  assert.match(html, />Get a key from OpenRouter ↗</);
  assert.match(
    html,
    /href="https:\/\/openrouter\.ai\/keys"[^>]*target="_blank"[^>]*rel="noreferrer noopener"/,
  );
  assert.match(html, /data-model-free[\s\S]*free\/one[\s\S]*free\/two/);
  // A key is never shown as text: a password field, no autocomplete, no spellcheck.
  assert.match(
    html,
    /<input id="ck-model-key"[^>]*type="password"[^>]*autoComplete="off"[^>]*spellCheck="false"/,
  );
  assert.match(html, /placeholder="sk-or-…"/);
});

test("with a model of the reader's own, the sheet says so and offers to remove it, and the free list is not shown", () => {
  const html = sheet({
    current: { vendor: "groq", key: "gsk_saved_key_value", model: "vendor/mine" },
    freeModels: ["free/one"],
  });
  assert.match(html, /Connected with vendor\/mine/);
  assert.match(html, />Remove key</);
  assert.equal(html.includes("data-model-free"), false);
  // The saved key is in the field, never printed as text on the page.
  assert.equal(
    html.replace(/value="gsk_saved_key_value"/, "").includes("gsk_saved_key_value"),
    false,
  );
});

test("the button names a picked free model, else the model that last answered", () => {
  const short = (id) => id.split("/").pop();
  const picked = renderToStaticMarkup(
    h(ModelChip, { model: null, label: "Model", onOpen() {}, picked: "free/one", format: short }),
  );
  assert.match(picked, /data-model-chip="picked"/);
  assert.match(picked, />one</);
  assert.match(picked, /title="free\/one"/);
  const served = renderToStaticMarkup(
    h(ModelChip, { model: null, label: "Model", onOpen() {}, served: "free/two", format: short }),
  );
  assert.match(served, /data-model-chip="free"/);
  assert.match(served, />two</);
  assert.match(served, /title="Answered by free\/two"/);
  assert.match(served, /aria-label="Model: two"/);
  // Own key wins over a pick.
  const own = renderToStaticMarkup(
    h(ModelChip, { model: "v/mine", label: "Model", onOpen() {}, picked: "free/one" }),
  );
  assert.match(own, /data-model-chip="own"/);
  assert.match(own, />v\/mine</);
});

test("with onFreePick the free models are a choice, automatic first, the pick checked", () => {
  const html = sheet({
    freeModels: ["free/one", "free/two"],
    freePick: "free/two",
    onFreePick() {},
    compareHref: "/models",
    format: (id) => id.split("/").pop(),
  });
  assert.match(html, /<fieldset[^>]*data-model-free/);
  assert.match(html, /role="radiogroup"/);
  const picks = [...html.matchAll(/aria-checked="(true|false)" data-model-pick="([^"]+)"/g)].map(
    (m) => [m[2], m[1]],
  );
  assert.deepEqual(picks, [
    ["auto", "false"],
    ["free/one", "false"],
    ["free/two", "true"],
  ]);
  assert.match(html, />Automatic</);
  assert.match(html, />two</);
  assert.match(html, /<a class="ck-model-link" href="\/models">Compare the free models<\/a>/);
  // A pick no longer offered falls back to automatic.
  const gone = sheet({ freeModels: ["free/one"], freePick: "free/old", onFreePick() {} });
  assert.match(gone, /aria-checked="true" data-model-pick="auto"/);
  // Without onFreePick: the list to read, as before.
  assert.doesNotMatch(sheet({ freeModels: ["free/one"] }), /role="radiogroup"/);
});

test("a product's own words for getting a key are kept when it has not set the new ones", () => {
  assert.match(sheet({ labels: { getKey: "Schlüssel holen" } }), />Schlüssel holen ↗</);
  assert.match(
    sheet({ labels: { getKey: "Schlüssel holen", getKeyFrom: "Schlüssel von {vendor}" } }),
    />Schlüssel von OpenRouter ↗</,
  );
});

test("the choice stands on a page without a sheet, and a kept key is said to be there", () => {
  const html = renderToStaticMarkup(
    h(ModelPicker, {
      vendors,
      current: { vendor: "groq", key: "", model: "vendor/mine" },
      keyKept: true,
      idPrefix: "think",
      check: async () => ({ ok: false }),
      onSave() {},
      onClear() {},
    }),
  );
  assert.equal(html.includes("<dialog"), false);
  assert.match(html, /Your key is saved\./);
  assert.match(html, /<input id="think-key"/);
  assert.match(html, /name="think-vendor"[^>]*checked=""[^>]*value="groq"/);
});

test("labels are the product's, and every one has a default", () => {
  for (const [k, v] of Object.entries(DEFAULT_MODEL_SHEET_LABELS))
    assert.ok(typeof v === "string" && v.trim(), `${k} has no default`);
  const html = sheet({ labels: { title: "Eigenes Modell verbinden", vendor: "Anbieter" } });
  assert.match(html, /aria-label="Eigenes Modell verbinden"/);
  assert.match(html, />Anbieter</);
});

test("a failed turn carries its way on, and Retry only where trying again can help", () => {
  const failure = chatTurnFailure(
    new ChatTurnError("Today's free questions are used up.", {
      kind: "limit",
      action: { label: "Get a pass", href: "/en/pass" },
      retry: false,
    }),
  );
  assert.deepEqual(failure, {
    message: "Today's free questions are used up.",
    kind: "limit",
    action: { label: "Get a pass", href: "/en/pass" },
    retry: false,
  });

  const html = renderToStaticMarkup(
    h(ChatMessage, {
      message: { id: "a", role: "assistant", content: "", failed: true, failure },
      onRetry() {},
    }),
  );
  assert.match(html, /<a class="ck-action ck-failure-action" href="\/en\/pass">Get a pass<\/a>/);
  assert.equal(html.includes("<button"), false, "Retry is offered where it cannot help");

  // Without an action and without retry:false, Retry is there as before.
  const plain = renderToStaticMarkup(
    h(ChatMessage, {
      message: {
        id: "b",
        role: "assistant",
        content: "",
        failed: true,
        failure: { message: "No." },
      },
      onRetry() {},
    }),
  );
  assert.match(plain, /class="ck-action"/);
  assert.equal(plain.includes("ck-failure-action"), false);
});

test("an action that is not a plain web link is dropped: a transport cannot put script under a turn", () => {
  for (const href of [
    "javascript:alert(1)",
    "//evil.example/x",
    "data:text/html,x",
    "http://plain.example",
    "",
  ]) {
    const failure = chatTurnFailure(new ChatTurnError("x", { action: { label: "Go", href } }));
    assert.equal(failure.action, undefined, `${href} was kept`);
  }
  assert.deepEqual(
    chatTurnFailure(
      new ChatTurnError("x", { action: { label: "Go", href: "https://example.org/a" } }),
    ).action,
    {
      label: "Go",
      href: "https://example.org/a",
    },
  );
});

test("the stylesheet gives the new controls full-size targets and a 16px field", () => {
  const css = readFileSync(new URL("../styles.css", import.meta.url), "utf8");
  // The way on is a .ck-action (a full-size target) with an outline.
  assert.match(css, /\.ck-failure-action\s*\{[^}]*border:/);
  for (const cls of ["ck-model-input", "ck-model-use", "ck-model-remove", "ck-model-link"]) {
    assert.match(
      css,
      new RegExp(`\\.${cls}\\s*\\{[^}]*min-height:\\s*var\\(--ck-target\\)`),
      `${cls} is smaller than a finger`,
    );
  }
  assert.match(css, /\.ck-model-input\s*\{[^}]*font-size:\s*max\(16px/);
});

// ── 0.48: the third choice, the note on free models, the store and the nudge ──

test("a product that sells no plan shows none", () => {
  assert.doesNotMatch(sheet({ freeModels: ["free/one"] }), /data-model-plan/);
});

test("the plan is offered as a link to where it is bought, in the product's words", () => {
  const html = sheet({
    plan: { href: "/pass" },
    labels: { planTitle: "Heidi Pass", planBody: "A stronger model.", planAction: "Get a pass" },
  });
  assert.match(html, /data-model-plan="offer"/);
  assert.match(html, /<h3[^>]*>Heidi Pass<\/h3>/);
  assert.match(html, /<a[^>]*href="\/pass"[^>]*>Get a pass<\/a>/);
});

test("a reader who holds the plan is told so and offered nothing", () => {
  const html = sheet({ plan: { href: "/pass", active: true } });
  assert.match(html, /data-model-plan="active"/);
  assert.match(html, new RegExp(DEFAULT_MODEL_SHEET_LABELS.planActive));
  assert.doesNotMatch(html, /href="\/pass"/);
});

test("with their own key connected, the plan is not pushed at the reader", () => {
  const html = sheet({
    plan: { href: "/pass" },
    current: { vendor: "groq", key: "gsk_EXAMPLENOTREAL", model: "m" },
  });
  assert.doesNotMatch(html, /data-model-plan/);
});

test("what the free models give up is said under them, only when the product says it", () => {
  const picker = { freeModels: ["free/one"], onFreePick() {} };
  assert.doesNotMatch(sheet(picker), /weaker/);
  const html = sheet({
    ...picker,
    labels: { freeNote: "Free models are weaker on hard questions." },
  });
  assert.match(html, /<p class="ck-model-hint">Free models are weaker on hard questions\.<\/p>/);
});

test("the choice is kept under the product's key and sent as `own` or `prefer`, never both", () => {
  const kept = new Map();
  globalThis.localStorage = {
    getItem: (k) => kept.get(k) ?? null,
    setItem: (k, v) => void kept.set(k, v),
    removeItem: (k) => void kept.delete(k),
  };
  try {
    const store = modelChoiceStore("test.model.a");
    assert.deepEqual(modelChoiceFields("test.model.a"), {});
    store.write({ own: null, pick: "free/two" });
    assert.deepEqual(modelChoiceFields("test.model.a"), { prefer: "free/two" });
    const own = { vendor: "groq", key: "gsk_EXAMPLENOTREAL", model: "m" };
    store.write({ own, pick: "free/two" });
    assert.deepEqual(modelChoiceFields("test.model.a"), { own });
    assert.equal(JSON.parse(kept.get("test.model.a")).own.model, "m");
    // Removing the key and the pick leaves nothing behind.
    store.write({ own: null, pick: "" });
    assert.equal(kept.has("test.model.a"), false);
    // Something unreadable in storage is nothing, not a crash.
    kept.set("test.model.b", "{not json");
    assert.deepEqual(modelChoiceFields("test.model.b"), {});
  } finally {
    delete globalThis.localStorage;
  }
});

test("the nudge is one line and a real button", () => {
  const html = renderToStaticMarkup(
    h(ModelNudge, { text: "A free model wrote this.", action: "Choose a model", onOpen() {} }),
  );
  assert.match(html, /<p class="ck-model-nudge"[^>]*><span>A free model wrote this\.<\/span>/);
  assert.match(html, /<button type="button">Choose a model<\/button>/);
});

test("server-held connections show independent app access and usage without soliciting a copied key", () => {
  const html = sheet({
    providerAccess: {
      appName: "Example app",
      connections: [
        { id: "one", provider: "Anthropic", savedIn: "Loki", allowed: false },
        {
          id: "two",
          provider: "xAI",
          savedIn: "Loki",
          allowed: true,
          usageHref: "/settings/usage",
        },
      ],
      onChange: async () => {},
    },
  });
  assert.match(html, /Allow Example app to use a connection/);
  assert.match(html, /Anthropic[\s\S]*Approval required\.[\s\S]*Allow Anthropic/);
  assert.match(html, /xAI[\s\S]*Allowed here\.[\s\S]*View xAI usage[\s\S]*Revoke xAI access/);
});

test("the connected app dollar limit is shown independently of connection approval", () => {
  const html = sheet({
    providerAccess: {
      appName: "Example app",
      connections: [],
      onChange: async () => {
        throw new Error("Unexpected approval");
      },
      appLimit: { monthlyLimitCents: 1250, onSave: async () => {} },
    },
  });
  assert.match(html, /Monthly app limit \(USD\)/);
  assert.match(html, /value="12.50"/);
  assert.match(html, /Save limit/);
  assert.doesNotMatch(html, /Revoke .* access/);
});
