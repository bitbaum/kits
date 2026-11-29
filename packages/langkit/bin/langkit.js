#!/usr/bin/env node
/**
 * langkit check <dir> [--source en] [--pending Ns,Ns] [--swiss de] [--json]
 *
 * Reads <dir>/<language>.json (files starting with "_" are skipped) and
 * fails when a language does not say what the source says. Put it in the
 * app's `verify`: "langkit check messages --source en --swiss de".
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { checkMessages, formatProblems } from "../dist/check.js";

const USAGE =
  "usage: langkit check <dir> [--source en] [--pending Namespace,Other] [--swiss de,de-CH] [--json]";

function fail(message) {
  console.error(message);
  process.exit(2);
}

const [command, ...rest] = process.argv.slice(2);
if (command === "--help" || command === "-h") {
  console.log(USAGE);
  process.exit(0);
}
if (command !== "check") fail(USAGE);

let dir;
const flags = { source: "en", pending: [], swiss: [], json: false };
for (let i = 0; i < rest.length; i++) {
  const arg = rest[i];
  const list = () =>
    (rest[++i] ?? fail(`${arg} needs a value\n${USAGE}`)).split(",").filter(Boolean);
  if (arg === "--source") flags.source = list()[0];
  else if (arg === "--pending") flags.pending = list();
  else if (arg === "--swiss") flags.swiss = list();
  else if (arg === "--json") flags.json = true;
  else if (arg.startsWith("-")) fail(`unknown option ${arg}\n${USAGE}`);
  else if (dir === undefined) dir = arg;
  else fail(USAGE);
}
if (!dir) fail(USAGE);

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
});
console.log(flags.json ? JSON.stringify(result, null, 2) : formatProblems(result));
// Not process.exit: a long --json report must finish writing to a pipe first.
process.exitCode = result.ok ? 0 : 1;
