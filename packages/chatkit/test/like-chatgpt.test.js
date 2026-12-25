// Code, formulas, editing a question and versions: what people know from the
// ChatGPT app, so that no product has to write it again.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { codeTokens, languageName, parseBlocks, parseInline } from "../dist/index.js";
import { ChatThread, Markdown } from "../dist/react/index.js";

const kinds = (code, lang) =>
  codeTokens(code, lang)
    .filter((t) => t.kind !== "text")
    .map((t) => `${t.kind}:${t.text}`);

test("code: joined, the pieces are the code again, whatever it is", () => {
  const samples = [
    ["def f(x):\n    # it's fine\n    return 'a' + \"b\\\"c\" + x ** 2.5e3", "python"],
    ["const a = `x ${b} // no`; // yes\nlet url = 'https://a.b/c'; /* open", "ts"],
    ["fn main<'a>() { let c = 'x'; }", "rust"],
    ["SELECT * FROM t WHERE a = 'it''s' -- all", "sql"],
    ['<a href="#x">don\'t</a><!-- c -->', "html"],
    ["a { color: #ff5c00; } /* c */", "css"],
    ['\u00fc = "\u{1F600}"\r\n\t#', ""],
  ];
  for (const [code, lang] of samples)
    assert.equal(
      codeTokens(code, lang)
        .map((t) => t.text)
        .join(""),
      code,
      lang,
    );
});

test("code: comments, strings, numbers, keywords and calls, by language", () => {
  assert.deepEqual(kinds("def area(r): # small\n    return 3.14 * r", "python"), [
    "keyword:def",
    "name:area",
    "comment:# small",
    "keyword:return",
    "number:3.14",
  ]);
  assert.deepEqual(kinds('let u = "https://x.y"; // go', "js"), [
    "keyword:let",
    'string:"https://x.y"',
    "comment:// go",
  ]);
  assert.deepEqual(kinds("SELECT 1 -- one", "sql"), [
    "keyword:SELECT",
    "number:1",
    "comment:-- one",
  ]);
  assert.deepEqual(kinds("curl https://x.y # get", "bash"), ["comment:# get"]);
  assert.deepEqual(kinds("+new\n-old\n same\n+++ b/file", "diff"), [
    "added:+new\n",
    "removed:-old\n",
  ]);
  assert.deepEqual(kinds("for you and me", "text"), []);
  assert.deepEqual(kinds('x = "still being wri', "python"), ['string:"still being wri']);
  assert.equal(languageName("ts"), "TypeScript");
  assert.equal(languageName("brainfuck"), "brainfuck");
});

test("code: a pathological text is read in no time", () => {
  const t0 = performance.now();
  for (const bad of [
    '"'.repeat(39_000),
    "/*".repeat(19_000),
    "`\\".repeat(19_000),
    "((((".repeat(9_000),
  ])
    codeTokens(bad, "js");
  assert.ok(performance.now() - t0 < 2000);
});

test("formulas are found, and money is not one", () => {
  assert.deepEqual(parseBlocks("so:\n$$E = mc^2$$\nand"), [
    { kind: "p", text: "so:" },
    { kind: "math", tex: "E = mc^2" },
    { kind: "p", text: "and" },
  ]);
  assert.deepEqual(parseBlocks("\\[\na\n+ b\n\\]"), [{ kind: "math", tex: "a\n+ b" }]);
  assert.deepEqual(
    parseBlocks("$$\\frac{1}{"),
    [{ kind: "math", tex: "\\frac{1}{" }],
    "still being written",
  );
  assert.deepEqual(parseInline("with \\(g = 9.81\\) here"), [
    { kind: "text", text: "with " },
    { kind: "math", tex: "g = 9.81" },
    { kind: "text", text: " here" },
  ]);
  assert.deepEqual(parseInline("from $5 to $10"), [{ kind: "text", text: "from $5 to $10" }]);
});

test("a formula is drawn by the app, or shown as it was written", () => {
  const text = "\\(x^2\\)";
  assert.match(renderToStaticMarkup(h(Markdown, { text })), /<code[^>]*>x\^2<\/code>/);
  const math = (tex, { display }) => h("i", null, `${tex}|${display}`);
  assert.match(
    renderToStaticMarkup(h(Markdown, { text, renderers: { math } })),
    /<i>x\^2\|false<\/i>/,
  );
  assert.match(
    renderToStaticMarkup(h(Markdown, { text, renderers: { math: () => null } })),
    /<code[^>]*>x\^2<\/code>/,
  );
});

test("a block of code says its language and offers exactly the code", () => {
  const html = renderToStaticMarkup(
    h(Markdown, { text: "```js\nlet a = 1 < 2;\n```", codeLabels: { copyCode: "Code kopieren" } }),
  );
  assert.match(html, /JavaScript/);
  assert.match(html, /Code kopieren/);
  assert.match(html, /<span class="ck-tok-keyword">let<\/span> a = /);
});

const messages = [
  { id: "u2", role: "user", content: "one", versions: ["u1", "u2"] },
  { id: "a2", role: "assistant", content: "two" },
  { id: "u3", role: "user", content: "three" },
  { id: "a3", role: "assistant", content: "four", versions: ["a3", "a4", "a5"] },
];
test("versions and Edit are there when the product can do them, and only then", () => {
  const plain = renderToStaticMarkup(h(ChatThread, { messages, onRetry() {} }));
  assert.doesNotMatch(plain, /ck-branch-nav|aria-label="Edit"/);
  assert.equal(plain.match(/Try again/g).length, 1, "only the last answer, as before");
  const all = renderToStaticMarkup(
    h(ChatThread, { messages, onRetry() {}, onEdit() {}, onVersion() {} }),
  );
  assert.match(all, /2 \/ 2/);
  assert.match(all, /1 \/ 3/);
  assert.equal(all.match(/aria-label="Edit"/g).length, 2);
  assert.equal(all.match(/Try again/g).length, 2, "any answer: nothing is lost");
  const live = renderToStaticMarkup(
    h(ChatThread, { messages, live: { text: "" }, onRetry() {}, onEdit() {}, onVersion() {} }),
  );
  assert.doesNotMatch(live, /ck-branch-nav|aria-label="Edit"|Try again/, "not while he answers");
});

test("another AI: offered where Try again is, with the name of who answered", () => {
  const another = {
    choices: (m) => (m.id === "a2" ? [] : [{ id: "opus", label: "Claude Opus" }]),
    onAsk() {},
    by: () => "Haiku 4.5",
  };
  const draw = (props) =>
    renderToStaticMarkup(h(ChatThread, { messages, onRetry() {}, another, ...props }));
  const last = draw({});
  assert.equal(last.match(/Ask another AI/g).length, 1, "the last answer only");
  assert.match(last, /ck-another-by">Haiku 4.5</);
  const all = draw({ onVersion() {} });
  assert.equal(all.match(/ck-another-by/g).length, 2);
  assert.equal(all.match(/Ask another AI/g).length, 1, "nobody else to ask: no button");
  assert.doesNotMatch(draw({ live: { text: "" } }), /Ask another AI/);
  const failed = draw({
    messages: [messages[0], { id: "f", role: "assistant", content: "", failed: true }],
  });
  assert.match(failed, /Ask another AI/, "most useful when the usual one failed");
  assert.doesNotMatch(failed, /ck-another-by/, "nobody wrote it");
});
