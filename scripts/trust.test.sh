#!/usr/bin/env bash
# scripts/trust.sh against a stand-in for npm: which calls it makes for a
# package that trusts nothing, the other CI, or this one already, and what it
# leaves alone. Nothing here reaches npm, and nobody is asked for a key. What
# the real `npm trust list --json` prints is not checked here: the script
# reads it loosely on purpose.
#
#   bash scripts/trust.test.sh
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

# npm, as far as trust.sh uses it. State is files: npm/<name>@<version> for a
# published version, trust/<name>.json for a package's trusts, one-trust for
# an npm that refuses a second trust (409), calls.log for what was asked.
mkdir -p "$WORK/bin"
cat >"$WORK/bin/npx" <<'FAKE'
#!/usr/bin/env node
const fs = require("fs");
const path = require("path");
const S = process.env.FAKE_NPM;
const args = process.argv.slice(4); // npx -y npm@12 <args>
fs.appendFileSync(path.join(S, "calls.log"), args.join(" ") + "\n");
const file = (name) => path.join(S, "trust", encodeURIComponent(name) + ".json");
const read = (name) => (fs.existsSync(file(name)) ? JSON.parse(fs.readFileSync(file(name), "utf8")) : []);
const write = (name, list) => fs.writeFileSync(file(name), JSON.stringify(list));
if (args[0] === "view") {
  const known = fs.readdirSync(path.join(S, "npm")).map(decodeURIComponent);
  const hit = args[1].lastIndexOf("@") > 0 ? known.includes(args[1]) : known.some((k) => k.startsWith(args[1] + "@"));
  if (hit) console.log(args[1].slice(args[1].lastIndexOf("@") + 1));
  process.exit(hit ? 0 : 1);
}
if (args[0] === "trust" && args[1] === "list") {
  if (fs.existsSync(path.join(S, "signed-out"))) { console.log(JSON.stringify({ error: { code: "EOTP", summary: "sign in" } })); process.exit(1); }
  const list = read(args[2]);
  if (list.length === 0) { console.log(JSON.stringify({ error: { code: "E404" } })); process.exit(1); }
  console.log(list.map((e) => JSON.stringify(e)).join("\n"));
  process.exit(0);
}
if (args[0] === "trust" && args[1] === "revoke") {
  write(args[4], read(args[4]).filter((e) => e.id !== args[3]));
  process.exit(0);
}
if (args[0] === "trust" && (args[1] === "github" || args[1] === "gitlab")) {
  const list = read(args[2]);
  if (fs.existsSync(path.join(S, "one-trust")) && list.length > 0) { console.error("npm error code E409"); process.exit(1); }
  const where = args[args.indexOf(args[1] === "github" ? "--repository" : "--project") + 1];
  write(args[2], [...list, { id: `new-${args[1]}`, type: args[1], claims: { repository: where, file: args[args.indexOf("--file") + 1] } }]);
  process.exit(0);
}
process.exit(2);
FAKE
chmod +x "$WORK/bin/npx"

fails=0
GITLAB_TRUST='[{"id":"old-gitlab","type":"gitlab","claims":{"project_path":"bitbaum/kits","ci_config_ref_uri":".gitlab-ci.yml"}}]'
OLD_REPO_TRUST='[{"id":"old-github","type":"github","claims":{"repository":"bitbaum/alpha","workflow_ref":"publish.yml"}}]'

# A fresh world: alpha has a version waiting, beta has none, hidden is private.
world() {
  rm -rf "$WORK/kits" "$WORK/npm"
  mkdir -p "$WORK/kits/scripts" "$WORK/npm/npm" "$WORK/npm/trust"
  cp "$HERE/trust.sh" "$HERE/trust-github.sh" "$HERE/trust-gitlab.sh" "$WORK/kits/scripts/"
  for p in "alpha 1.1.0 false" "beta 2.0.0 false" "hidden 0.1.0 true"; do
    set -- $p
    mkdir -p "$WORK/kits/packages/$1"
    printf '{ "name": "@test/%s", "version": "%s", "private": %s }\n' "$1" "$2" "$3" >"$WORK/kits/packages/$1/package.json"
  done
  touch "$WORK/npm/npm/%40test%2Falpha%401.0.0" "$WORK/npm/npm/%40test%2Fbeta%402.0.0"
  : >"$WORK/npm/calls.log"
}
trusts() { printf '%s' "$2" >"$WORK/npm/trust/$(node -p 'encodeURIComponent(process.argv[1])' "$1").json"; }
has() { grep -q "$2" "$WORK/npm/trust/$(node -p 'encodeURIComponent(process.argv[1])' "$1").json" 2>/dev/null; }
go() { (cd "$WORK" && env -i PATH="$WORK/bin:$PATH" HOME="$HOME" FAKE_NPM="$WORK/npm" TRUST_TEST=1 TRUST_PAUSE=0 bash "$WORK/kits/scripts/$1" "${@:2}" 2>&1) || echo "exit $?"; }
# expect <what it is> <condition...>: every condition is a command that must hold.
expect() { local name="$1"; shift; if "$@"; then echo "ok   $name"; else echo "FAIL $name"; echo "$OUT" | sed 's/^/     /'; fails=$((fails + 1)); fi; }
said() { grep -qF -- "$1" <<<"$OUT"; }
asked() { grep -qFx -- "$1" "$WORK/npm/calls.log"; }
never() { ! grep -qF -- "$1" "$WORK/npm/calls.log"; }

world; trusts @test/alpha "$GITLAB_TRUST"; trusts @test/beta "$GITLAB_TRUST"
OUT=$(go trust-github.sh)
expect "no folder named: the package with a version waiting, and only it" said "the packages with a version waiting: alpha"
expect "the exact words npm is asked" asked "trust github @test/alpha --file publish.yml --repository bitbaum/kits --allow-publish --yes"
expect "GitHub is trusted" has @test/alpha new-github
expect "and what it trusted before stays" has @test/alpha old-gitlab
expect "nothing is revoked" never "trust revoke"
expect "the other package is not touched" never "@test/beta --file"
expect "it ends well" said "trusted 1, failed 0"

OUT=$(go trust-github.sh)
expect "a second run leaves it alone" said "already  @test/alpha"

world; trusts @test/alpha "$GITLAB_TRUST"; trusts @test/beta "$GITLAB_TRUST"
OUT=$(go trust-github.sh --all)
expect "--all: every public package" has @test/beta new-github
expect "--all: a private package is skipped" said "skipped  @test/hidden"
expect "--all: the ones with nothing to publish are named, with the two days" said "No version waiting for npm: beta"
expect "--all: GitLab stays the fallback" has @test/beta old-gitlab

world; trusts @test/alpha "$GITLAB_TRUST"; trusts @test/beta "$GITLAB_TRUST"; touch "$WORK/npm/one-trust"
OUT=$(go trust-github.sh --all)
expect "npm keeps one trust: a package about to publish is moved" has @test/alpha new-github
expect "its old trust is revoked for that" asked "trust revoke --id old-gitlab @test/alpha"
expect "npm keeps one trust: a package with nothing to publish keeps the trust that works" has @test/beta old-gitlab
expect "and is said so" said "left     @test/beta"

world; trusts @test/beta "$GITLAB_TRUST"; touch "$WORK/npm/one-trust"
OUT=$(go trust-github.sh beta --only)
expect "--only moves it whatever is waiting" has @test/beta new-github
expect "--only takes the old trust away" asked "trust revoke --id old-gitlab @test/beta"

world; trusts @test/alpha "$OLD_REPO_TRUST"
OUT=$(go trust-github.sh alpha --only)
expect "a trust for the package's old repository is not this one" has @test/alpha new-github
expect "and --only removes it" asked "trust revoke --id old-github @test/alpha"

world; touch "$WORK/npm/signed-out"
OUT=$(go trust-github.sh alpha)
expect "npm not signed in: said, and the run fails" said "FAILED   @test/alpha: npm trust list said EOTP"
expect "with a failing exit" said "exit 1"

world
OUT=$(go trust-gitlab.sh alpha)
expect "the GitLab wrapper still trusts the GitLab job" asked "trust gitlab @test/alpha --file .gitlab-ci.yml --project bitbaum/kits --allow-publish --yes"

[ "$fails" = 0 ] || { echo "$fails case(s) failed"; exit 1; }
echo "trust.sh: every case as expected"
