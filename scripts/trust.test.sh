#!/usr/bin/env bash
# scripts/trust.sh against stand-ins for npm and for the registry: which
# calls it makes, in which order, and what it leaves alone. Nothing here
# reaches npm, and nobody is asked for a key. What the real
# `npm trust list --json` prints is not checked here: the script reads it
# loosely on purpose, and only for `--only`.
#
#   bash scripts/trust.test.sh
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
mkdir -p "$WORK/bin"

# State is files under $FAKE_NPM: npm/<name>@<version> for a published
# version, trust/<name>.json for a package's trusts, calls.log for what npm
# was asked and curl.log for what the registry was.

# The registry, as curl sees it: one call with a list of addresses, answered
# "<which> <200|404>" for each: a version, or (asked by `head`) a package.
cat >"$WORK/bin/curl" <<'STAND_IN'
#!/usr/bin/env bash
S="$FAKE_NPM"
[ "$1" = --config ] || exit 2
echo "curl" >>"$S/curl.log"
grep -q '^head$' "$2" && head=1 || head=0
n=0
while read -r url; do
  path="${url#https://registry.npmjs.org/}"; path="${path//%2f//}"
  echo "$path" >>"$S/curl.log"
  if [ -f "$S/silent" ]; then code=000
  elif [ "$head" = 1 ]; then ls "$S/npm" | grep -q "^$(printf '%s' "$path" | sed 's#/#%2F#;s#@#%40#')%40" && code=200 || code=404
  else name="${path%/*}"; [ -f "$S/npm/$(printf '%s@%s' "$name" "${path##*/}" | sed 's#/#%2F#;s#@#%40#g')" ] && code=200 || code=404
  fi
  echo "$n $code"; n=$((n + 1))
done < <(sed -n 's/^url = "\(.*\)"$/\1/p' "$2")
STAND_IN

# The computer's own npm: all it is asked for is to fetch npm 12, once.
cat >"$WORK/bin/npm" <<'STAND_IN'
#!/usr/bin/env bash
echo "FETCH $*" >>"$FAKE_NPM/calls.log"
[ "$1" = install ] && [ "$2" = --prefix ] || exit 2
mkdir -p "$3/node_modules/npm/bin" && cp "$FAKE_NPM/../npm-12.js" "$3/node_modules/npm/bin/npm-cli.js"
STAND_IN

# npx is what the script must never go through again.
printf '#!/usr/bin/env bash\necho "NPX $*" >>"$FAKE_NPM/calls.log"\nexit 2\n' >"$WORK/bin/npx"

# npm 12, as far as trust.sh uses it. `challenge-after` holds how many calls
# it still answers before it wants the key again (EOTP), as npm does when its
# five minutes are over. `hide-own` leaves this job's trust out of the list.
cat >"$WORK/npm-12.js" <<'STAND_IN'
const fs = require("fs");
const path = require("path");
const S = process.env.FAKE_NPM;
const args = process.argv.slice(2);
if (args[0] === "--version") { console.log("12.2.3"); process.exit(0); }
fs.appendFileSync(path.join(S, "calls.log"), args.join(" ") + "\n");
const file = (name) => path.join(S, "trust", encodeURIComponent(name) + ".json");
const read = (name) => (fs.existsSync(file(name)) ? JSON.parse(fs.readFileSync(file(name), "utf8")) : []);
const write = (name, list) => fs.writeFileSync(file(name), JSON.stringify(list));
const limit = path.join(S, "challenge-after");
if (fs.existsSync(limit)) {
  const left = Number(fs.readFileSync(limit, "utf8"));
  if (left <= 0) {
    if (args.includes("--json")) console.log(JSON.stringify({ error: { code: "EOTP", summary: "This operation requires a one-time password." } }));
    else console.error("npm error code EOTP\nnpm error This operation requires a one-time password.");
    process.exit(1);
  }
  fs.writeFileSync(limit, String(left - 1));
}
if (args[0] === "trust" && args[1] === "list") {
  let list = read(args[2]);
  if (fs.existsSync(path.join(S, "hide-own"))) list = list.filter((e) => !String(e.id).startsWith("new-"));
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
  // npm keeps several trusts for a package, and refuses one it has already.
  if (list.some((e) => e.id === `new-${args[1]}`)) { console.error("npm error code E409"); process.exit(1); }
  const where = args[args.indexOf(args[1] === "github" ? "--repository" : "--project") + 1];
  write(args[2], [...list, { id: `new-${args[1]}`, type: args[1], claims: { repository: where, file: args[args.indexOf("--file") + 1] } }]);
  process.exit(0);
}
process.exit(2);
STAND_IN
chmod +x "$WORK/bin/"*

fails=0
GITLAB_TRUST='[{"id":"old-gitlab","type":"gitlab","claims":{"project_path":"bitbaum/kits","ci_config_ref_uri":".gitlab-ci.yml"}}]'
OLD_REPO_TRUST='[{"id":"old-github","type":"github","claims":{"repository":"bitbaum/alpha","workflow_ref":"publish.yml"}}]'

# A fresh world: alpha and gamma have a version waiting, beta has none,
# hidden is private. The folder npm 12 is kept in lives on between worlds
# only when a case says so.
world() {
  rm -rf "$WORK/kits" "$WORK/npm" "$WORK/cache"
  mkdir -p "$WORK/kits/scripts" "$WORK/npm/npm" "$WORK/npm/trust"
  cp "$HERE/trust.sh" "$HERE/trust-github.sh" "$HERE/trust-gitlab.sh" "$WORK/kits/scripts/"
  for p in "alpha 1.1.0 false" "beta 2.0.0 false" "gamma 0.3.0 false" "hidden 0.1.0 true"; do
    set -- $p
    mkdir -p "$WORK/kits/packages/$1"
    printf '{ "name": "@test/%s", "version": "%s", "private": %s }\n' "$1" "$2" "$3" >"$WORK/kits/packages/$1/package.json"
  done
  touch "$WORK/npm/npm/%40test%2Falpha%401.0.0" "$WORK/npm/npm/%40test%2Fbeta%402.0.0" "$WORK/npm/npm/%40test%2Fgamma%400.2.0"
  again
}
again() { : >"$WORK/npm/calls.log"; : >"$WORK/npm/curl.log"; }
trusts() { printf '%s' "$2" >"$WORK/npm/trust/$(node -p 'encodeURIComponent(process.argv[1])' "$1").json"; }
has() { grep -q "$2" "$WORK/npm/trust/$(node -p 'encodeURIComponent(process.argv[1])' "$1").json" 2>/dev/null; }
go() { (cd "$WORK" && env -i PATH="$WORK/bin:$PATH" HOME="$HOME" FAKE_NPM="$WORK/npm" TRUST_NPM_HOME="$WORK/cache/npm-12" TRUST_TEST=1 TRUST_PAUSE=0 bash "$WORK/kits/scripts/$1" "${@:2}" 2>&1) || echo "exit $?"; }
# expect <what it is> <command...>: it must hold.
expect() { local name="$1"; shift; if "$@"; then echo "ok   $name"; else echo "FAIL $name"; echo "$OUT" | sed 's/^/     /'; sed 's/^/     npm: /' "$WORK/npm/calls.log"; fails=$((fails + 1)); fi; }
said() { grep -qF -- "$1" <<<"$OUT"; }
unsaid() { ! grep -qF -- "$1" <<<"$OUT"; }
asked() { grep -qFx -- "$1" "$WORK/npm/calls.log"; }
never() { ! grep -qF -- "$1" "$WORK/npm/calls.log"; }
calls() { [ "$(grep -c . "$WORK/npm/calls.log" || true)" = "$1" ]; }
reads() { [ "$(grep -cx curl "$WORK/npm/curl.log" || true)" = "$1" ]; }
GRANT_ALPHA="trust github @test/alpha --file publish.yml --repository bitbaum/kits --allow-publish --yes"
GRANT_GAMMA="trust github @test/gamma --file publish.yml --repository bitbaum/kits --allow-publish --yes"

world
OUT=$(go trust-github.sh --list)
expect "--list: which packages are waiting" said "waiting  @test/alpha@1.1.0"
# One call for the versions, one for the packages whose version is not there.
expect "--list: read from the registry, in two calls for all packages" reads 2
expect "--list: npm is not asked anything, nor fetched" calls 0

world; trusts @test/alpha "$GITLAB_TRUST"; trusts @test/beta "$GITLAB_TRUST"
OUT=$(go trust-github.sh)
expect "no folder named: the packages with a version waiting, and only they" said "the packages with a version waiting: alpha gamma"
expect "before the key: how many, and how long" said "2 package(s): alpha gamma. This takes under a minute."
expect "npm 12 is fetched once" asked "FETCH install --prefix $WORK/cache/npm-12 --no-audit --no-fund --loglevel=error npm@12"
expect "the exact words npm is asked" asked "$GRANT_ALPHA"
# The fetch, and one call for each package: no `view` to find the waiting
# ones, no read of a package's trusts, nothing through npx.
expect "one npm call for each package, and no other" calls 3
expect "never through npx" never "NPX"
expect "GitHub is trusted" has @test/alpha new-github
expect "and what it trusted before stays" has @test/alpha old-gitlab
expect "the package with nothing waiting is not touched" never "@test/beta"
expect "it ends well" said "trusted 2, failed 0"

again; OUT=$(go trust-github.sh)
expect "a second run: npm 12 is not fetched again" never "FETCH"
expect "a second run: a package that trusts the job is left alone" said "already  @test/alpha"
expect "a second run: still one call for each" calls 2

world; trusts @test/beta "$GITLAB_TRUST"
OUT=$(go trust-github.sh --all)
expect "--all: every public package" has @test/beta new-github
expect "--all: a private package is skipped" said "skipped  @test/hidden"
expect "--all: the ones with nothing to publish are named, with the two days" said "No version waiting for npm: beta"
expect "--all: GitLab stays the fallback" has @test/beta old-gitlab
expect "--all: nothing is ever revoked without --only" never "trust revoke"

world; trusts @test/beta "$GITLAB_TRUST"; trusts @test/alpha "$OLD_REPO_TRUST"
OUT=$(go trust-github.sh alpha beta --only)
expect "--only takes the old trust away" asked "trust revoke --id old-gitlab @test/beta"
expect "--only: a trust for the package's old repository goes too" asked "trust revoke --id old-github @test/alpha"
expect "--only: this job's trust stays" has @test/beta new-github

world; trusts @test/beta "$GITLAB_TRUST"; touch "$WORK/npm/hide-own"
OUT=$(go trust-github.sh beta --only)
expect "--only: nothing is revoked when this job's trust is not in npm's list" never "trust revoke"
expect "and it says why" said "its other trusts stay"

# npm wants the key again after the first package.
world; echo 1 >"$WORK/npm/challenge-after"
OUT=$(go trust-github.sh alpha gamma beta)
expect "a challenge mid-run: one sentence, what is done and what is not" said "Done: @test/alpha. Not done: gamma beta."
expect "a challenge mid-run: it stops at the first refusal" never "@test/beta"
expect "a challenge mid-run: it fails" said "exit 1"
rm "$WORK/npm/challenge-after"; again
OUT=$(go trust-github.sh alpha gamma beta)
expect "the run after: the finished one is not asked about again" never "@test/alpha"
expect "the run after: and is said to be done" said "already  @test/alpha (done in the run before)"
expect "the run after: only the rest" asked "$GRANT_GAMMA"
expect "the run after: two packages, two calls" calls 2
expect "the run after: it ends well" said "trusted 2, failed 0"
again; OUT=$(go trust-github.sh alpha)
expect "a later run starts afresh" asked "$GRANT_ALPHA"

world; echo 0 >"$WORK/npm/challenge-after"
OUT=$(go trust-github.sh)
expect "not signed in at all: nothing is done, and it says so" said "Done: none. Not done: alpha gamma."

world; touch "$WORK/npm/silent"
OUT=$(go trust-github.sh alpha)
expect "the registry does not answer: nothing is changed" said "the registry did not answer for @test/alpha"
expect "and npm is not asked" calls 0

world
OUT=$(go trust-gitlab.sh alpha)
expect "the GitLab wrapper: the same order, the GitLab job" asked "trust gitlab @test/alpha --file .gitlab-ci.yml --project bitbaum/kits --allow-publish --yes"
expect "the GitLab wrapper: one call beside the fetch" calls 2

[ "$fails" = 0 ] || { echo "$fails case(s) failed"; exit 1; }
echo "trust.sh: every case as expected"
