#!/usr/bin/env bash
# Once per package, ever: tell npm that .gitlab-ci.yml in gitlab.com/bitbaum/kits
# may publish it. A package not on npm yet is published from here first (npm
# trusts only packages that exist), so a new package is one sign-in. One npm sign-in with the security key covers the whole run
# (tick "do not challenge for 5 minutes" when npm asks). Run it right before
# the package's first release this way: npm drops a trust that has not
# published within 2 days.
#
#   scripts/trust-gitlab.sh <folder> [folder ...]
#
# `--all` does every package in packages/. npm keeps ONE trust per package:
# a package that already trusts this GitLab job is left alone, and one that
# trusts anything else (its old GitHub workflow) has that entry revoked first,
# because adding a second fails and the GitLab publish then ends in ENEEDAUTH
# (what happened to bip-kit and chartkit on 2026-11-21).
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
PROJECT="${GITLAB_PROJECT:-bitbaum/kits}"
# `npm trust` needs npm >= 11.15, and returned 400 on 11.x for us (2026-10): use 12.
NPM=(npx -y npm@12)

folders=("$@")
[ ${#folders[@]} -gt 0 ] || { echo "name the package folder(s), or --all" >&2; exit 2; }
[ "${folders[0]}" = --all ] && folders=($(ls packages))

# Sign in FIRST, with npm on the terminal itself. Every call below is read by
# this script, and npm only offers its sign-in page when it writes straight to a
# terminal: captured, it ends in EOTP at once (2026-12-23). The five minutes
# without a challenge that npm offers here cover the rest of the run.
if [ -t 0 ] && [ -t 1 ]; then
  echo "npm asks for your security key now. Tick \"do not challenge for 5 minutes\"."
  "${NPM[@]}" trust list "$(node -p "require('./packages/${folders[0]}/package.json').name")" || true
else
  echo "run this in a terminal window: npm needs one to ask for the security key" >&2; exit 2
fi
ok=0; failed=()
for f in "${folders[@]}"; do
  name=$(node -p "require('./packages/$f/package.json').name")
  # A package npm has never seen cannot be trusted: publish its first version
  # from here first, on the same sign-in, so a new package is ONE approval
  # instead of publish, trust and a release within 2 days.
  if ! "${NPM[@]}" view "$name" version >/dev/null 2>&1; then
    if [ "$(node -p "require('./packages/$f/package.json').private === true")" = true ]; then
      echo "skipped  $name (private: set \"private\": false to publish it)"; continue
    fi
    ver=$(node -p "require('./packages/$f/package.json').version")
    echo "=== first publish of $name@$ver from this computer"
    pnpm install --frozen-lockfile --filter "$name..." >/dev/null
    pnpm --filter "$name" run --if-present build >/dev/null
    tmp=$(mktemp -d); (cd "packages/$f" && pnpm pack --pack-destination "$tmp" >/dev/null)
    # publishConfig.provenance is for CI: npm can only sign provenance on a
    # recognised CI provider and refuses on a laptop (EUSAGE "provider: null").
    # The first version goes up unsigned; every later one comes from GitLab, signed.
    if ! "${NPM[@]}" publish "$tmp"/*.tgz --access public --provenance=false; then
      echo "FAILED   $name (first publish)"; failed+=("$name"); rm -rf "$tmp"; continue
    fi
    rm -rf "$tmp"; sleep 5
  fi
  # A failed `--json` call still prints JSON ({"error": ...}) and exits 1, so
  # never append a fallback to it: `|| echo '[]'` made two documents and the
  # parse below crashed instead of saying npm wanted a sign-in (EOTP).
  entries=$("${NPM[@]}" trust list "$name" --json || true)
  plan=$(printf '%s' "$entries" | PROJECT="$PROJECT" node -e '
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
    for (const e of d) {
      const s = JSON.stringify(e).toLowerCase();
      if (s.includes("gitlab") && s.includes(process.env.PROJECT.toLowerCase())) console.log("KEEP", e.id ?? "?");
      else if (e.id) console.log("REVOKE", e.id);
    }')
  if grep -q '^ERROR' <<<"$plan"; then
    echo "FAILED   $name: npm trust list said $(sed -n 's/^ERROR //p' <<<"$plan")"; failed+=("$name"); continue
  fi
  if grep -q '^KEEP' <<<"$plan"; then echo "already  $name"; ok=$((ok + 1)); continue; fi
  while read -r action id; do
    [ "$action" = REVOKE ] || continue
    "${NPM[@]}" trust revoke --id "$id" "$name" && echo "revoked  $name (old trust $id)"
    sleep 2
  done <<<"$plan"
  out=$("${NPM[@]}" trust gitlab "$name" --file .gitlab-ci.yml --project "$PROJECT" --allow-publish --yes 2>&1) && rc=0 || rc=$?
  if [ "$rc" = 0 ]; then
    echo "trusted  $name"; ok=$((ok + 1))
  elif grep -q 'E409' <<<"$out"; then
    # npm: "a trusted publisher configuration that a token could also match
    # already exists". The list above did not show it, but it is there.
    echo "already  $name (npm: trust exists)"; ok=$((ok + 1))
  else
    printf '%s\n' "$out" >&2; echo "FAILED   $name"; failed+=("$name")
  fi
  sleep 2
done
echo "trusted $ok, failed ${#failed[@]}${failed:+: ${failed[*]}}"
[ ${#failed[@]} -eq 0 ]
