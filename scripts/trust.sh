#!/usr/bin/env bash
# Once per package: tell npm which CI job may publish it. Called through
# scripts/trust-github.sh (where releases come from) and
# scripts/trust-gitlab.sh (the job before it, kept until every package has
# moved). One npm sign-in with the security key covers the whole run (tick
# "do not challenge for 5 minutes" when npm asks).
#
#   scripts/trust-github.sh                  # the packages with a version waiting
#   scripts/trust-github.sh <folder> [...]   # these packages
#   scripts/trust-github.sh --all            # every package in packages/
#   scripts/trust-github.sh --all --only     # and take every other trust away
#
# What it does for each package:
#   - It already trusts the job: left alone.
#   - npm has never seen it: its first version is published from here first,
#     on the same sign-in (npm trusts only packages that exist).
#   - Otherwise the trust is ADDED, and what the package trusted before
#     stays, so the job that published it yesterday still can. `--only`
#     takes the others away afterwards.
#   - npm refuses a second trust (its 409; what happened to bip-kit and
#     chartkit on 2026-11-21): the old one is revoked and the new one given,
#     but only for a package with a version waiting, or with `--only`. For
#     the rest the old trust is left, because of the next line.
#
# npm drops a NEW trust that has not published within 2 days
# (docs.npmjs.com/trusted-publishers). So a package is moved right before it
# releases: with no folder named, the run takes the packages whose version is
# not on npm yet. After `--all`, release the others within two days, or their
# new trust is gone and has to be given again.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
# `npm trust` needs npm >= 11.15, and returned 400 on 11.x for us (2026-10): use 12.
NPM=(npx -y npm@12)

TO=""; ONLY=0; ALL=0; folders=()
while [ $# -gt 0 ]; do
  case "$1" in
    --to) TO="${2:-}"; shift 2 ;;
    --only) ONLY=1; shift ;;
    --all) ALL=1; shift ;;
    --pending) shift ;; # the default, named
    -*) echo "unknown option $1" >&2; exit 2 ;;
    *) folders+=("$1"); shift ;;
  esac
done
case "$TO" in
  github)
    WHERE="${GITHUB_REPO:-bitbaum/kits}"; FILE=publish.yml
    grant() { "${NPM[@]}" trust github "$1" --file "$FILE" --repository "$WHERE" --allow-publish --yes; } ;;
  gitlab)
    WHERE="${GITLAB_PROJECT:-bitbaum/kits}"; FILE=.gitlab-ci.yml
    grant() { "${NPM[@]}" trust gitlab "$1" --file "$FILE" --project "$WHERE" --allow-publish --yes; } ;;
  *) echo "call scripts/trust-github.sh or scripts/trust-gitlab.sh" >&2; exit 2 ;;
esac

field() { node -p "require('./packages/$1/package.json').$2"; }
# A version of this package that npm does not have yet: it will publish soon.
waiting() { [ "$(field "$1" 'private === true')" = false ] && [ -z "$("${NPM[@]}" view "$(field "$1" name)@$(field "$1" version)" version 2>/dev/null)" ]; }

if [ "$ALL" = 1 ]; then
  folders=($(ls packages))
elif [ ${#folders[@]} -eq 0 ]; then
  for f in $(ls packages); do if waiting "$f"; then folders+=("$f"); fi; done
  [ ${#folders[@]} -gt 0 ] || { echo "no package has a version waiting for npm: name the folder(s), or --all"; exit 0; }
  echo "the packages with a version waiting: ${folders[*]}"
fi
for f in "${folders[@]}"; do
  [ -f "packages/$f/package.json" ] || { echo "no package at packages/$f" >&2; exit 2; }
done

# Sign in FIRST, with npm on the terminal itself. Every call below is read by
# this script, and npm only offers its sign-in page when it writes straight to a
# terminal: captured, it ends in EOTP at once (2026-12-23). The five minutes
# without a challenge that npm offers here cover the rest of the run.
if [ -n "${TRUST_TEST:-}" ]; then
  : # scripts/trust.test.sh: npm is a stand-in, and nobody is asked anything
elif [ -t 0 ] && [ -t 1 ]; then
  echo "npm asks for your security key now. Tick \"do not challenge for 5 minutes\"."
  "${NPM[@]}" trust list "$(field "${folders[0]}" name)" || true
else
  echo "run this in a terminal window: npm needs one to ask for the security key" >&2; exit 2
fi

# The trusts a package has, one line each: KEEP <id> for the job wanted here,
# OTHER <id> for anything else, ERROR <code> when npm would not say.
plan_for() {
  "${NPM[@]}" trust list "$1" --json 2>/dev/null | TO="$TO" WHERE="$WHERE" FILE="$FILE" node -e '
    // A failed `--json` call still prints JSON ({"error": ...}) and exits 1, so
    // nothing is appended to it: a fallback made two documents and the parse
    // crashed instead of saying npm wanted a sign-in (EOTP).
    // With two or more trusts npm prints one JSON document per trust, back to
    // back (design-tokens, 2026-12-08): read them as one array.
    const raw = require("fs").readFileSync(0, "utf8").trim() || "[]";
    let d;
    try { d = JSON.parse(raw); } catch { d = JSON.parse("[" + raw.replace(/}\s*{/g, "},{") + "]"); }
    if (d && d.error) {
      if (d.error.code !== "E404") { console.log("ERROR", d.error.code, d.error.authUrl || d.error.summary || ""); process.exit(); }
      d = [];
    }
    if (!Array.isArray(d)) d = Object.values(d).find(Array.isArray) || [d];
    const { TO, WHERE, FILE } = process.env;
    const other = TO === "github" ? "gitlab" : "github";
    for (const e of d) {
      const s = JSON.stringify(e).toLowerCase();
      const wanted = s.includes(TO) && !s.includes(other) && s.includes(WHERE.toLowerCase()) && s.includes(FILE.toLowerCase());
      if (wanted) console.log("KEEP", e.id ?? "?");
      else if (e.id) console.log("OTHER", e.id);
    }' || true
}
revoke_others() {
  while read -r action id; do
    [ "$action" = OTHER ] || continue
    "${NPM[@]}" trust revoke --id "$id" "$1" >/dev/null && echo "revoked  $1 (old trust $id)"
    sleep "${TRUST_PAUSE:-2}"
  done <<<"$2"
}

ok=0; failed=(); idle=()
for f in "${folders[@]}"; do
  name=$(field "$f" name)
  # A package npm has never seen cannot be trusted: publish its first version
  # from here first, on the same sign-in, so a new package is ONE approval
  # instead of publish, trust and a release within 2 days.
  if ! "${NPM[@]}" view "$name" version >/dev/null 2>&1; then
    if [ "$(field "$f" 'private === true')" = true ]; then
      echo "skipped  $name (private: set \"private\": false to publish it)"; continue
    fi
    ver=$(field "$f" version)
    echo "=== first publish of $name@$ver from this computer"
    pnpm install --frozen-lockfile --filter "$name..." >/dev/null
    pnpm --filter "$name" run --if-present build >/dev/null
    tmp=$(mktemp -d); (cd "packages/$f" && pnpm pack --pack-destination "$tmp" >/dev/null)
    # publishConfig.provenance is for CI: npm can only sign provenance on a
    # recognised CI provider and refuses on a laptop (EUSAGE "provider: null").
    # The first version goes up unsigned; every later one comes from CI.
    if ! "${NPM[@]}" publish "$tmp"/*.tgz --access public --provenance=false; then
      echo "FAILED   $name (first publish)"; failed+=("$name"); rm -rf "$tmp"; continue
    fi
    rm -rf "$tmp"; sleep 5
  fi
  if [ "$(field "$f" 'private === true')" = true ]; then
    echo "skipped  $name (private)"; continue
  fi
  plan=$(plan_for "$name")
  if grep -q '^ERROR' <<<"$plan"; then
    echo "FAILED   $name: npm trust list said $(sed -n 's/^ERROR //p' <<<"$plan")"; failed+=("$name"); continue
  fi
  if grep -q '^KEEP' <<<"$plan"; then
    echo "already  $name"; ok=$((ok + 1))
    if [ "$ONLY" = 1 ]; then revoke_others "$name" "$plan"; fi
    continue
  fi
  out=$(grant "$name" 2>&1) && rc=0 || rc=$?
  if [ "$rc" != 0 ] && grep -q 'E409' <<<"$out" && grep -q '^OTHER' <<<"$plan"; then
    # npm: "a trusted publisher configuration that a token could also match
    # already exists". It keeps one trust for this package: the old one has
    # to go first. Only when the new one will be used in time.
    if [ "$ONLY" = 1 ] || waiting "$f"; then
      revoke_others "$name" "$plan"
      plan=""
      out=$(grant "$name" 2>&1) && rc=0 || rc=$?
    else
      echo "left     $name (npm keeps one trust, and it has no version waiting: run this again right before its next release)"
      ok=$((ok + 1)); continue
    fi
  fi
  if [ "$rc" = 0 ]; then
    echo "trusted  $name"; ok=$((ok + 1))
    if ! waiting "$f"; then idle+=("$f"); fi
    if [ "$ONLY" = 1 ]; then revoke_others "$name" "$plan"; fi
  elif grep -q 'E409' <<<"$out"; then
    # The list above did not show it, but it is there.
    echo "already  $name (npm: trust exists)"; ok=$((ok + 1))
  else
    printf '%s\n' "$out" >&2; echo "FAILED   $name"; failed+=("$name")
  fi
  sleep "${TRUST_PAUSE:-2}"
done
echo "trusted $ok, failed ${#failed[@]}${failed:+: ${failed[*]}}"
if [ ${#idle[@]} -gt 0 ]; then
  echo "No version waiting for npm: ${idle[*]}"
  echo "npm drops a new trust that has not published within 2 days: release these by then, or run this again before their next release."
fi
[ ${#failed[@]} -eq 0 ]
