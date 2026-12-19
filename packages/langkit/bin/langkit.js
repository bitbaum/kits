#!/usr/bin/env node
/**
 * langkit check <dir> [--source en] [--pending Ns,Ns] [--swiss de]
 *                     [--strict-order] [--code src,app [--fail-unused]] [--json]
 * langkit pseudo <dir> --out <dir> [--source en] [--locales en-XA,ar-XB]
 *
 * check reads <dir>/<language>.json (files starting with "_" are skipped) and
 * fails when a language does not say what the source says. Put it in the
 * app's `verify`: "langkit check messages --source en --swiss de".
 *
 * --code also lists source messages no code under those folders appears to
 * ask for. That list is a report (exit 0) unless --fail-unused is given.
 *
 * pseudo writes <out>/en-XA.json and <out>/ar-XB.json from the source: test
 * languages for a layout check. Not into the messages folder: they are made,
 * never translated, and `check` would read them as languages.
 */
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { checkMessages, findUnused, formatProblems } from "../dist/check.js";
import { PSEUDO_LOCALES, pseudoLocalize } from "../dist/pseudo.js";

const USAGE =
  "usage: langkit check <dir> [--source en] [--pending Namespace,Other] [--swiss de,de-CH]\n" +
  "                           [--strict-order] [--code src,app [--fail-unused]] [--json]\n" +
  "       langkit pseudo <dir> --out <dir> [--source en] [--locales en-XA,ar-XB]";

function fail(message) {
  console.error(message);
  process.exit(2);
}

const [command, ...rest] = process.argv.slice(2);
if (command === "--help" || command === "-h") {
  console.log(USAGE);
  process.exit(0);
}
if (command !== "check" && command !== "pseudo") fail(USAGE);

let dir;
const flags = {
  source: "en",
  pending: [],
  swiss: [],
  code: [],
  failUnused: false,
  json: false,
  strictOrder: false,
  out: undefined,
  locales: PSEUDO_LOCALES,
};
for (let i = 0; i < rest.length; i++) {
  const arg = rest[i];
  const list = () =>
    (rest[++i] ?? fail(`${arg} needs a value\n${USAGE}`)).split(",").filter(Boolean);
  if (arg === "--source") flags.source = list()[0];
  else if (arg === "--pending") flags.pending = list();
  else if (arg === "--swiss") flags.swiss = list();
  else if (arg === "--code") flags.code = list();
  else if (arg === "--fail-unused") flags.failUnused = true;
  else if (arg === "--json") flags.json = true;
  else if (arg === "--strict-order") flags.strictOrder = true;
  else if (arg === "--out" && command === "pseudo") flags.out = list()[0];
  else if (arg === "--locales" && command === "pseudo") flags.locales = list();
  else if (arg.startsWith("-")) fail(`unknown option ${arg}\n${USAGE}`);
  else if (dir === undefined) dir = arg;
  else fail(USAGE);
}
if (!dir) fail(USAGE);

if (command === "pseudo") {
  if (!flags.out) fail(`langkit pseudo: --out <dir> is required\n${USAGE}`);
  if (resolve(flags.out) === resolve(dir)) {
    fail("langkit pseudo: --out must not be the messages folder (check would read them)");
  }
  const unknown = flags.locales.filter((l) => !PSEUDO_LOCALES.includes(l));
  if (unknown.length > 0) fail(`langkit pseudo: not a pseudo-locale: ${unknown.join(", ")}`);
  const from = join(dir, `${flags.source}.json`);
  let table;
  try {
    table = JSON.parse(readFileSync(from, "utf8"));
  } catch (error) {
    fail(`langkit pseudo: cannot read ${from} (${error.message})`);
  }
  mkdirSync(flags.out, { recursive: true });
  for (const locale of flags.locales) {
    const target = join(flags.out, `${locale}.json`);
    writeFileSync(target, `${JSON.stringify(pseudoLocalize(table, locale), null, 2)}\n`);
    console.log(`langkit pseudo: wrote ${target}`);
  }
  process.exit(0);
}

let files;
try {
  files = readdirSync(dir).filter((f) => f.endsWith(".json") && !f.startsWith("_"));
} catch {
  fail(`langkit check: cannot read the folder ${dir}`);
}
if (files.length === 0) fail(`langkit check: no <language>.json files in ${dir}`);

const tables = {};
for (const file of files) {
  try {
    tables[file.slice(0, -".json".length)] = JSON.parse(readFileSync(join(dir, file), "utf8"));
  } catch (error) {
    fail(`langkit check: ${join(dir, file)} is not valid JSON (${error.message})`);
  }
}
if (!tables[flags.source]) fail(`langkit check: ${dir} has no ${flags.source}.json (the source)`);

const result = checkMessages({
  source: flags.source,
  tables,
  pending: flags.pending,
  swiss: flags.swiss,
  strictOrder: flags.strictOrder,
});
const SKIP = new Set(["node_modules", ".next", "dist", "build", "out", "coverage", ".git"]);
const CODE = /\.(?:[cm]?[jt]sx?)$/;
function walk(path, files) {
  let stat;
  try {
    stat = statSync(path);
  } catch {
    fail(`langkit check: cannot read ${path} (named in --code)`);
  }
  if (stat.isFile()) {
    if (CODE.test(path)) files.push({ path, text: readFileSync(path, "utf8") });
    return files;
  }
  for (const entry of readdirSync(path)) {
    if (!SKIP.has(entry) && !entry.startsWith(".")) walk(join(path, entry), files);
  }
  return files;
}

let unused;
if (flags.code.length > 0) {
  const files = flags.code.flatMap((dir) => walk(dir, []));
  unused = { ...findUnused(tables[flags.source], files), files: files.length };
}

if (flags.json) {
  console.log(JSON.stringify(unused ? { ...result, unused } : result, null, 2));
} else {
  console.log(formatProblems(result));
  if (unused) {
    const head = `langkit check: ${unused.unused.length} of ${unused.total} "${flags.source}" message(s) no code in ${flags.code.join(", ")} (${unused.files} files) appears to ask for`;
    console.log(
      unused.unused.length === 0
        ? `${head}.`
        : [`${head}:`, ...unused.unused.map((k) => `  unused     ${k}`)].join("\n"),
    );
  }
}
const failed = !result.ok || (flags.failUnused && unused && unused.unused.length > 0);
// Not process.exit: a long --json report must finish writing to a pipe first.
process.exitCode = failed ? 1 : 0;
