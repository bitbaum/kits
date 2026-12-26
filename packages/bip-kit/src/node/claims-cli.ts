#!/usr/bin/env node
/**
 * `bip-claims check`: for a product's `verify`.
 *
 *   bip-claims check [--claims claims.json] [--root .] [--live] [--json]
 *
 * Exit 0 clean, 1 findings, 2 could not look. Without `--live` it uses no
 * network: a claim whose proof is an address is counted as skipped, and said.
 */
import { findingLine } from "../claims.js";
import { runClaimsCheck } from "./claims.js";

const args = process.argv.slice(2);
const flag = (name: string) => args.includes(name);
const value = (name: string) => {
  const at = args.indexOf(name);
  return at >= 0 ? args[at + 1] : undefined;
};

if (args[0] !== "check") {
  console.error("usage: bip-claims check [--claims claims.json] [--root .] [--live] [--json]");
  process.exit(2);
}

const run = await runClaimsCheck({
  root: value("--root"),
  claims: value("--claims"),
  live: flag("--live"),
});

if (flag("--json")) console.log(JSON.stringify(run, null, 2));
else if (run.exit === 2) console.error(`claims: could not look. ${run.problem}`);
else {
  for (const finding of run.findings) console.log(findingLine(finding));
  const skipped =
    (run.skippedUrls ? `; ${run.skippedUrls} address(es) not probed (pass --live)` : "") +
    (run.excluded ? `; ${run.excluded} file(s) left out by the list ("notPages")` : "");
  console.log(
    run.findings.length
      ? `\nclaims: ${run.findings.length} finding(s) in ${run.pages} file(s)${skipped}`
      : `claims: ${run.pages} file(s) agree with the list${skipped}`,
  );
}
process.exit(run.exit);
