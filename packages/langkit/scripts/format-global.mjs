/**
 * dist/format.global.js: dist/format.js for a page with no bundler, as
 * `<script src=".../format.global.js">`, which sets `langkit.format` and
 * `langkit.createFormatter` (beside anything else already on `langkit`).
 *
 * The same compiled code, wrapped, not a second build: src/format.ts imports
 * nothing, so removing its `export` keywords is all a script tag needs. If it
 * ever imports something, this fails the build rather than shipping a file
 * that breaks in the browser.
 */
import { readFileSync, writeFileSync } from "node:fs";

const dist = new URL("../dist/", import.meta.url);
const { version } = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
const source = readFileSync(new URL("format.js", dist), "utf8");

if (/^\s*import\s/m.test(source) || /^\s*export\s*(\{|\*|default)/m.test(source)) {
  throw new Error("format-global: dist/format.js must import nothing and export only declarations");
}
const names = [...source.matchAll(/^export (?:function|const|class) (\w+)/gm)].map((m) => m[1]);
if (!names.includes("format") || !names.includes("createFormatter")) {
  throw new Error("format-global: format and createFormatter must be exported");
}

const body = source
  .replace(/^export (?=function|const|class)/gm, "")
  .replace(/^\/\/# sourceMappingURL=.*$/m, "")
  .trimEnd();
const global = `/*! @bitbaum/langkit ${version} format.global.js, MIT */
(function (root) {
  "use strict";
${body}
  root.langkit = Object.assign(root.langkit || {}, { ${names.join(", ")} });
})(typeof globalThis !== "undefined" ? globalThis : self);
`;
writeFileSync(new URL("format.global.js", dist), global);
