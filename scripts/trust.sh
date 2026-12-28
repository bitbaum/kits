#!/usr/bin/env bash
# Once per package: tell npm which CI job may publish it. Called through
# scripts/trust-github.sh (where releases come from) and
# scripts/trust-gitlab.sh (the job before it, kept until every package has
# moved). One tap of the security key, and under a minute.
#
#   scripts/trust-github.sh                  # the packages with a version waiting
#   scripts/trust-github.sh <folder> [...]   # these packages
#   scripts/trust-github.sh --all            # every package in packages/
#   scripts/trust-github.sh --all --only     # and take every other trust away
#   scripts/trust-github.sh --list           # say which are waiting, and stop
#
# What it does for each package:
#   - npm has never seen it: its first version is published from here first,
#     on the same sign-in (npm trusts only packages that exist).
#   - Otherwise the trust is ADDED, and what the package trusted before
#     stays, so the job that published it yesterday still can. `--only`
#     takes the others away afterwards.
#   - npm refuses the new trust as one it has (its 409): the package trusts
#     this job already, and is left alone. Nothing is ever taken away
#     without `--only`: npm keeps several trusts for a package (seen on
#     2026-12-28: GitHub's beside GitLab's on all four).
#
# npm drops a NEW trust that has not published within 2 days
# (docs.npmjs.com/trusted-publishers). So a package is moved right before it
# releases: with no folder named, the run takes the packages whose version is
# not on npm yet. After `--all`, release the others within two days, or their
# new trust is gone and has to be given again.
#
# HOW IT STAYS UNDER A MINUTE. npm asks for the key once and then does not
# ask again for five minutes. On 2026-12-28 a run of four packages took 8
# minutes 50 and asked many times: every call went through `npx -y npm@12`
# (four seconds each) and the packages with a version waiting were found by
# asking npm about each one, so the run outlasted those five minutes. Now
# everything that needs no key happens BEFORE the sign-in: which packages are
# waiting is read from the registry itself, all at once; npm 12 is fetched
# once and kept; a first version is built and packed. After the key there are
# only the calls that need it, one for each package where nothing is in the
# way. Should npm ask again all the same, the run stops and says what is done.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
REGISTRY="${NPM_REGISTRY:-https://registry.npmjs.org}"
# `npm trust` needs npm >= 11.15, and returned 400 on 11.x for us (2026-10):
# npm 12, in a folder of its own, fetched once and called directly from then on.
NPM_HOME="${TRUST_NPM_HOME:-${XDG_CACHE_HOME:-$HOME/.cache}/bitbaum-kits/npm-12}"
CLI="$NPM_HOME/node_modules/npm/bin/npm-cli.js"
NPM=(node "$CLI")

TO=""; ONLY=0; ALL=0; LIST=0; named=()
while [ $# -gt 0 ]; do
  case "$1" in
    --to) TO="${2:-}"; shift 2 ;;
    --only) ONLY=1; shift ;;
    --all) ALL=1; shift ;;
    --list) LIST=1; shift ;;
    --pending) shift ;; # the default, named
    -*) echo "unknown option $1" >&2; exit 2 ;;
    *) named+=("$1"); shift ;;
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
for f in "${named[@]}"; do
  [ -f "packages/$f/package.json" ] || { echo "no package at packages/$f" >&2; exit 2; }
done

# ── Before the key ───────────────────────────────────────────────────────────

# Every package's name, version and whether it is private, in one read.
declare -A NAME VERSION PRIVATE STATE
while IFS=$'\t' read -r f name version private; do
  NAME[$f]=$name; VERSION[$f]=$version; PRIVATE[$f]=$private
done < <(node -e '
  const fs = require("fs");
  for (const f of fs.readdirSync("packages").sort()) {
    let p;
    try { p = JSON.parse(fs.readFileSync(`packages/${f}/package.json`, "utf8")); } catch { continue; }
    console.log([f, p.name, p.version, p.private === true].join("\t"));
  }')
all=($(printf '%s\n' "${!NAME[@]}" | sort))

# What npm has of each, asked of the registry itself and of all at once: no
# sign-in, and about a second for the lot. `on`: this version is there.
# `waiting`: the package is, this version is not, so it publishes soon.
# `new`: npm has never seen the package.
scan=$(mktemp -d); trap 'rm -rf "$scan"' EXIT
# Reads "<folder> <address>" lines and answers "<folder> <200|404|…>" for
# each. ONE curl for all of them, on one connection: a curl for each package
# was as fast the first time and then held up for seconds by the registry,
# which does not like two dozen connections at once from one place.
registry() {
  local how="$1" cfg="$scan/curl.cfg" n=0 f address
  local -a who=()
  printf 'parallel\nparallel-max = 24\nsilent\nconnect-timeout = 3\nmax-time = 6\nwrite-out = "%%{urlnum} %%{http_code}\\n"\n' >"$cfg"
  if [ "$how" = head ]; then echo head >>"$cfg"; fi
  while read -r f address; do
    who[n]=$f; n=$((n + 1))
    printf 'url = "%s"\noutput = "/dev/null"\n' "$address" >>"$cfg"
  done
  [ "$n" -gt 0 ] || return 0
  { curl --config "$cfg" 2>/dev/null || true; } | while read -r at code; do echo "${who[$at]} $code"; done
}
# Asks about these folders, and once more about any that got no answer.
declare -A ANSWER
ask() {
  local how="$1" f code; shift
  local -a need
  for _try in 1 2; do
    need=()
    for f in "$@"; do case "${ANSWER[$f]:-}" in 200 | 404) ;; *) need+=("$f") ;; esac; done
    [ ${#need[@]} -gt 0 ] || return 0
    while read -r f code; do ANSWER[$f]=$code; done < <(
      for f in "${need[@]}"; do
        at="$REGISTRY/${NAME[$f]//\//%2f}"
        if [ "$how" = head ]; then echo "$f $at"; else echo "$f $at/${VERSION[$f]}"; fi
      done | registry "$how"
    )
  done
}
public=(); for f in "${all[@]}"; do if [ "${PRIVATE[$f]}" = true ]; then STATE[$f]=private; else public+=("$f"); fi; done
# Is this version there?
ask get "${public[@]}"
missing=()
for f in "${public[@]}"; do
  case "${ANSWER[$f]:-}" in 200) STATE[$f]=on ;; 404) missing+=("$f") ;; *) STATE[$f]=unknown ;; esac
done
# Where it is not: is the package there at all?
for f in "${missing[@]}"; do unset "ANSWER[$f]"; done
ask head "${missing[@]}"
for f in "${missing[@]}"; do
  case "${ANSWER[$f]:-}" in 200) STATE[$f]=waiting ;; 404) STATE[$f]=new ;; *) STATE[$f]=unknown ;; esac
done
waiting() { [ "${STATE[$1]}" = waiting ] || [ "${STATE[$1]}" = new ]; }

if [ "$ALL" = 1 ]; then
  folders=("${all[@]}")
elif [ ${#named[@]} -gt 0 ]; then
  folders=("${named[@]}")
else
  folders=()
  for f in "${all[@]}"; do if waiting "$f"; then folders+=("$f"); fi; done
  if [ ${#folders[@]} -eq 0 ]; then
    echo "no package has a version waiting for npm$([ "$LIST" = 1 ] || echo ": name the folder(s), or --all")"; exit 0
  fi
  echo "the packages with a version waiting: ${folders[*]}"
fi
if [ "$LIST" = 1 ]; then
  for f in "${folders[@]}"; do echo "${STATE[$f]}  ${NAME[$f]}@${VERSION[$f]}"; done
  exit 0
fi
for f in "${folders[@]}"; do
  [ "${STATE[$f]}" != unknown ] || { echo "the registry did not answer for ${NAME[$f]}: nothing was changed. Try again." >&2; exit 1; }
done

# A run that npm stopped half-way left the names it had finished: they are
# not asked about again. The note is good for a quarter of an hour.
resume="$(dirname "$NPM_HOME")/resume-$TO"
finished=""
if [ -f "$resume" ] && [ -n "$(find "$resume" -mmin -15 2>/dev/null)" ]; then finished=$(cat "$resume"); fi
todo=()
for f in "${folders[@]}"; do
  if [ "${PRIVATE[$f]}" = true ]; then
    echo "skipped  ${NAME[$f]} (private: set \"private\": false to publish it)"
  elif grep -qxF "${NAME[$f]}" <<<"$finished"; then
    echo "already  ${NAME[$f]} (done in the run before)"
  else
    todo+=("$f")
  fi
done
[ ${#todo[@]} -gt 0 ] || { rm -f "$resume"; echo "nothing left to do"; exit 0; }

# npm 12, once. Kept, so the next run does not fetch it at all.
if [ ! -f "$CLI" ] || ! "${NPM[@]}" --version 2>/dev/null | grep -q '^12\.'; then
  echo "fetching npm 12, once (kept in ${NPM_HOME/#$HOME/\~})"
  mkdir -p "$NPM_HOME"
  npm install --prefix "$NPM_HOME" --no-audit --no-fund --loglevel=error npm@12 >/dev/null
fi

# A package npm has never seen cannot be trusted: its first version goes up
# from here, on the same sign-in. Built and packed now, so that after the key
# there is only the upload.
declare -A TARBALL
for f in "${todo[@]}"; do
  [ "${STATE[$f]}" = new ] || continue
  echo "packing  ${NAME[$f]}@${VERSION[$f]}, which npm has never seen"
  pnpm install --frozen-lockfile --filter "${NAME[$f]}..." >/dev/null
  pnpm --filter "${NAME[$f]}" run --if-present build >/dev/null
  mkdir -p "$scan/pack-$f"; (cd "packages/$f" && pnpm pack --pack-destination "$scan/pack-$f" >/dev/null)
  TARBALL[$f]=$(ls "$scan/pack-$f"/*.tgz)
done

# ── The key ──────────────────────────────────────────────────────────────────

# Sign in with npm on the terminal itself. Every call after it is read by
# this script, and npm only offers its sign-in page when it writes straight to a
# terminal: captured, it ends in EOTP at once (2026-12-23).
echo "${#todo[@]} package(s): ${todo[*]}. This takes $([ ${#todo[@]} -le 15 ] && echo "under a minute" || echo "about two minutes")."
if [ -n "${TRUST_TEST:-}" ]; then
  : # scripts/trust.test.sh: npm is a stand-in, and nobody is asked anything
elif [ -t 0 ] && [ -t 1 ]; then
  echo "npm asks for your security key now, once. Tick \"do not challenge for 5 minutes\"."
  "${NPM[@]}" trust list "${NAME[${todo[0]}]}" || true
else
  echo "run this in a terminal window: npm needs one to ask for the security key" >&2; exit 2
fi

# ── After the key: only what needs it ────────────────────────────────────────

# npm wants the key again: said by its code, in whatever it printed.
challenged() { grep -q 'EOTP' <<<"$1"; }

# `--only`: every trust but this job's is taken away. The one read of a
# package's trusts happens here and nowhere else. Nothing is revoked unless
# this job's own trust is recognised among them: a list that cannot be read
# must not cost a package the trust that works.
only_this() {
  local name="$1" plan action id out
  plan=$("${NPM[@]}" trust list "$name" --json 2>/dev/null | TO="$TO" WHERE="$WHERE" FILE="$FILE" node -e '
    // A failed `--json` call still prints JSON ({"error": ...}) and exits 1, so
    // nothing is appended to it: a fallback made two documents and the parse
    // crashed instead of saying npm wanted a sign-in (EOTP).
    // With two or more trusts npm prints one JSON document per trust, back to
    // back (design-tokens, 2026-12-08): read them as one array.
    const raw = require("fs").readFileSync(0, "utf8").trim() || "[]";
    let d;
    try { d = JSON.parse(raw); } catch { d = JSON.parse("[" + raw.replace(/}\s*{/g, "},{") + "]"); }
    if (d && d.error) { console.log("ERROR", d.error.code, d.error.authUrl || d.error.summary || ""); process.exit(); }
    if (!Array.isArray(d)) d = Object.values(d).find(Array.isArray) || [d];
    const { TO, WHERE, FILE } = process.env;
    const other = TO === "github" ? "gitlab" : "github";
    for (const e of d) {
      const s = JSON.stringify(e).toLowerCase();
      const wanted = s.includes(TO) && !s.includes(other) && s.includes(WHERE.toLowerCase()) && s.includes(FILE.toLowerCase());
      if (wanted) console.log("KEEP", e.id ?? "?");
      else if (e.id) console.log("OTHER", e.id);
    }' || true)
  if grep -q '^ERROR EOTP' <<<"$plan"; then return 1; fi
  if ! grep -q '^KEEP' <<<"$plan"; then
    echo "kept     $name: its other trusts stay, because this job's own was not found in npm's list"
    return 0
  fi
  while read -r action id; do
    [ "$action" = OTHER ] || continue
    if out=$("${NPM[@]}" trust revoke --id "$id" "$name" 2>&1); then echo "revoked  $name (old trust $id)"
    elif challenged "$out"; then return 1
    else printf '%s\n' "$out" >&2; echo "kept     $name (old trust $id could not be revoked)"; fi
  done <<<"$plan"
  return 0
}

ok=0; failed=(); idle=(); done_names=(); stopped=""
for i in "${!todo[@]}"; do
  f="${todo[$i]}"; name="${NAME[$f]}"
  if [ "${STATE[$f]}" = new ]; then
    echo "=== first publish of $name@${VERSION[$f]} from this computer"
    # publishConfig.provenance is for CI: npm can only sign provenance on a
    # recognised CI provider and refuses on a laptop (EUSAGE "provider: null").
    # The first version goes up unsigned; every later one comes from CI.
    if ! "${NPM[@]}" publish "${TARBALL[$f]}" --access public --provenance=false; then
      echo "FAILED   $name (first publish)"; failed+=("$name"); continue
    fi
    sleep "${TRUST_PAUSE:-3}"
  fi
  # The one call a package needs. No read of its trusts first: when it has
  # this one already, npm says so here (409).
  out=$(grant "$name" 2>&1) && rc=0 || rc=$?
  if [ "$rc" = 0 ]; then
    said="trusted  $name"
    if ! waiting "$f"; then idle+=("$f"); fi
  elif challenged "$out"; then
    stopped=$i; break
  elif grep -q 'E409' <<<"$out"; then
    # "a trusted publisher configuration that a token could also match already exists"
    said="already  $name"
  else
    printf '%s\n' "$out" >&2; echo "FAILED   $name"; failed+=("$name"); continue
  fi
  # With `--only` a package is done when the others are gone too: stopped
  # before that, the next run comes back to it.
  if [ "$ONLY" = 1 ] && ! only_this "$name"; then echo "$said"; stopped=$i; break; fi
  echo "$said"; ok=$((ok + 1)); done_names+=("$name")
  sleep "${TRUST_PAUSE:-0.5}"
done

if [ -n "$stopped" ]; then
  # npm asked for the key again, and a captured call cannot answer it. Stop
  # here rather than fail the same way for each one left.
  rest=("${todo[@]:$stopped}")
  mkdir -p "$(dirname "$resume")"
  { [ -z "$finished" ] || printf '%s\n' "$finished"; [ ${#done_names[@]} -eq 0 ] || printf '%s\n' "${done_names[@]}"; } >"$resume"
  echo "npm asked for the key again, so this stops here. Done: ${done_names[*]:-none}. Not done: ${rest[*]:-none}."
  echo "Run the same command again: it asks for the key once and does only the rest."
  exit 1
fi
rm -f "$resume"
echo "trusted $ok, failed ${#failed[@]}${failed:+: ${failed[*]}}"
if [ ${#idle[@]} -gt 0 ]; then
  echo "No version waiting for npm: ${idle[*]}"
  echo "npm drops a new trust that has not published within 2 days: release these by then, or run this again before their next release."
fi
[ ${#failed[@]} -eq 0 ]
