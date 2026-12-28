#!/usr/bin/env bash
# scripts/ci-publish.sh decides the same thing on both CIs: which packages a
# run publishes. Checked here on a small repository made for the purpose, with
# CI_PUBLISH_DRY=1, so nothing is installed and nothing reaches npm. Then the
# publishing itself, with stand-ins for npm and pnpm: what a run says and how
# it ends when npm takes a version, refuses the job, or has the version
# already.
#
#   bash scripts/ci-publish.test.sh
set -euo pipefail
SCRIPT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/ci-publish.sh"
REPO="$(mktemp -d)"
trap 'rm -rf "$REPO"' EXIT

git -C "$REPO" init -q -b main
commit() { git -C "$REPO" add -A && git -C "$REPO" -c user.name=test -c user.email=test@example.invalid commit -q -m "$1" && git -C "$REPO" rev-parse HEAD; }
pkg() { mkdir -p "$REPO/packages/$1" && printf '{ "name": "@test/%s", "version": "%s", "private": %s, "repository": { "url": "git+https://github.com/%s.git" } }\n' "$1" "$2" "${3:-false}" "${4:-test/kits}" >"$REPO/packages/$1/package.json"; }
pkg alpha 1.0.0; pkg hidden 1.0.0 true; pkg still 2.0.0; pkg elsewhere 3.0.0 false test/elsewhere
FIRST=$(commit first)
# A version raised, a package that is new, a private one raised, one untouched.
pkg alpha 1.1.0; pkg newkit 0.1.0; pkg hidden 1.1.0 true
SECOND=$(commit second)

fails=0
# run <what it is> <expected exit> <expected output> VAR=value ...
run() {
  local name="$1" want_rc="$2" want="$3"; shift 3
  local out rc=0
  out=$(cd "$REPO" && env -i PATH="$PATH" HOME="$HOME" CI_PUBLISH_DRY=1 "$@" bash "$SCRIPT" 2>&1) || rc=$?
  if [ "$rc" = "$want_rc" ] && [ "$out" = "$want" ]; then echo "ok   $name"; return; fi
  echo "FAIL $name"; echo "  exit $rc, wanted $want_rc"; echo "  got:    ${out//$'\n'/ | }"; echo "  wanted: ${want//$'\n'/ | }"
  fails=$((fails + 1))
}
ZERO=0000000000000000000000000000000000000000
GITLAB="(gitlab, --provenance=false)"
GITHUB="(github, --provenance)"
BOTH() { printf 'would publish alpha 1.1.0 %s\nwould publish newkit 0.1.0 %s' "$1" "$1"; }

# A push to main: what changed, a new package included, a private one never.
run "GitLab, a push that raised versions" 0 "$(BOTH "$GITLAB")" CI_COMMIT_BEFORE_SHA="$FIRST"
run "GitHub, a push that raised versions" 0 "$(BOTH "$GITHUB")" \
  GITHUB_ACTIONS=true GITHUB_REF_TYPE=branch GITHUB_REF_NAME=main PUBLISH_BEFORE="$FIRST" PUBLISH_PACKAGES=
run "GitLab, a push that raised nothing" 0 "no package version changed — nothing to publish" CI_COMMIT_BEFORE_SHA="$SECOND"
run "GitHub, a push that raised nothing" 0 "no package version changed — nothing to publish" \
  GITHUB_ACTIONS=true GITHUB_REF_TYPE=branch GITHUB_REF_NAME=main PUBLISH_BEFORE="$SECOND"
run "GitHub, no commit before the push" 0 "no previous commit for this push (new branch?) — publishing nothing" \
  GITHUB_ACTIONS=true GITHUB_REF_TYPE=branch GITHUB_REF_NAME=main PUBLISH_BEFORE="$ZERO"

# A tag: that package, whatever the push before it was.
run "GitLab, a tag" 0 "would publish alpha 1.1.0 $GITLAB" CI_COMMIT_TAG=alpha-v1.1.0 CI_COMMIT_BEFORE_SHA="$ZERO"
run "GitHub, a tag" 0 "would publish alpha 1.1.0 $GITHUB" \
  GITHUB_ACTIONS=true GITHUB_REF_TYPE=tag GITHUB_REF_NAME=alpha-v1.1.0 PUBLISH_BEFORE="$ZERO"

# A run by hand: the folders named, at the version they have now, changed or not.
run "GitHub, by hand" 0 "$(printf 'would publish still 2.0.0 %s\nwould publish alpha 1.1.0 %s' "$GITHUB" "$GITHUB")" \
  GITHUB_ACTIONS=true GITHUB_REF_TYPE=branch GITHUB_REF_NAME=main PUBLISH_BEFORE= PUBLISH_PACKAGES="still alpha"
run "GitHub, by hand, a folder that is not there" 1 "no package at packages/nokit" \
  GITHUB_ACTIONS=true GITHUB_REF_TYPE=branch GITHUB_REF_NAME=main PUBLISH_PACKAGES="alpha nokit"
run "GitHub, by hand, a name that is no folder" 1 "no package at packages/../alpha" \
  GITHUB_ACTIONS=true GITHUB_REF_TYPE=branch GITHUB_REF_NAME=main PUBLISH_PACKAGES="../alpha"

# Each CI reads its own words only.
run "GitHub does not read GitLab's tag" 0 "no package version changed — nothing to publish" \
  GITHUB_ACTIONS=true GITHUB_REF_TYPE=branch GITHUB_REF_NAME=main PUBLISH_BEFORE="$SECOND" CI_COMMIT_TAG=alpha-v1.1.0
run "GitLab does not read a run by hand" 0 "no package version changed — nothing to publish" \
  CI_COMMIT_BEFORE_SHA="$SECOND" PUBLISH_PACKAGES="alpha"

# ── The publishing itself, against stand-ins ─────────────────────────────────
#
# npm here: a version it is sent becomes visible at the third time of asking,
# as on the real registry, where it takes minutes. mode/<folder> makes it
# refuse: `needauth` (the job is not trusted) or `duplicate` (another run
# published it first). pnpm packs a file that names the package. sleep does
# not sleep.
FAKE="$(mktemp -d)"
trap 'rm -rf "$REPO" "$FAKE"' EXIT
mkdir -p "$FAKE/bin"
cat >"$FAKE/bin/npm" <<'STAND_IN'
#!/usr/bin/env bash
S="$FAKE_NPM"
case "$1" in
  install | --version) [ "$1" = --version ] && echo 11.99.0; exit 0 ;;
  view)
    key="${2//\//_}"
    [ -f "$S/seen/$key" ] && { echo "${2##*@}"; exit 0; }
    [ -f "$S/slow" ] && exit 0
    if [ -f "$S/sent/$key" ]; then
      echo x >>"$S/sent/$key"
      [ "$(wc -l <"$S/sent/$key")" -ge 3 ] && mv "$S/sent/$key" "$S/seen/$key" && echo "${2##*@}"
    fi
    exit 0 ;;
  publish)
    what=$(cat "$2"); folder=$(basename "$2" .tgz); shift 2
    echo "publish $what $*" >>"$S/calls.log"
    case "$(cat "$S/mode/$folder" 2>/dev/null)" in
      needauth) echo "npm error code ENEEDAUTH"; exit 1 ;;
      duplicate) echo "npm error 403 Forbidden - You cannot publish over the previously published versions: ${what##*@}."; exit 1 ;;
    esac
    echo "+ $what"; : >"$S/sent/${what//\//_}"; exit 0 ;;
esac
exit 2
STAND_IN
cat >"$FAKE/bin/pnpm" <<'STAND_IN'
#!/usr/bin/env bash
if [ "$1" = pack ]; then node -p 'const p = require("./package.json"); p.name + "@" + p.version' >"$3/$(basename "$PWD").tgz"; fi
exit 0
STAND_IN
printf '#!/usr/bin/env bash\nexit 0\n' >"$FAKE/bin/corepack"
printf '#!/usr/bin/env bash\necho sleep >>"$FAKE_NPM/calls.log"\n' >"$FAKE/bin/sleep"
chmod +x "$FAKE/bin/"*

# publish <what it is> <expected exit> <folders> [mode/<folder>=<mode> ...] [VAR=value ...]
# leaves what the run said in $OUT and what npm was asked in $FAKE/npm/calls.log
publish() {
  local name="$1" want_rc="$2" folders="$3"; shift 3
  rm -rf "$FAKE/npm"; mkdir -p "$FAKE/npm/seen" "$FAKE/npm/sent" "$FAKE/npm/mode"; : >"$FAKE/npm/calls.log"
  local env=()
  for arg in "$@"; do
    case "$arg" in mode/*) echo "${arg#*=}" >"$FAKE/npm/${arg%%=*}" ;; seen/*) : >"$FAKE/npm/$arg" ;; slow) : >"$FAKE/npm/slow" ;; *) env+=("$arg") ;; esac
  done
  local rc=0
  OUT=$(cd "$REPO" && env -i PATH="$FAKE/bin:$PATH" HOME="$HOME" FAKE_NPM="$FAKE/npm" PUBLISH_RESULT="$FAKE/npm/result.tsv" PUBLISH_PACKAGES="$folders" "${env[@]}" bash "$SCRIPT" 2>&1) || rc=$?
  if [ "$rc" = "$want_rc" ]; then echo "ok   $name"; else echo "FAIL $name (exit $rc, wanted $want_rc)"; echo "$OUT" | sed 's/^/     /'; fails=$((fails + 1)); fi
}
# check <what it is> <command...>: it must hold
check() { local name="$1"; shift; if "$@"; then echo "ok   $name"; else echo "FAIL $name"; echo "$OUT" | sed 's/^/     /'; sed 's/^/     npm: /' "$FAKE/npm/calls.log"; fails=$((fails + 1)); fi; }
said() { grep -qF -- "$1" <<<"$OUT"; }
unsaid() { ! grep -qF -- "$1" <<<"$OUT"; }
asked() { grep -qFx -- "$1" "$FAKE/npm/calls.log"; }
waits() { [ "$(grep -cx sleep "$FAKE/npm/calls.log")" = "$1" ]; }
# What the run noted for the job that tells the owner: "<state> <folder> <name> <version>".
noted() { grep -qFx -- "$(printf '%s\t%s\t%s\t%s' $1)" "$FAKE/npm/result.tsv" 2>/dev/null; }
ON_GITHUB=(GITHUB_ACTIONS=true GITHUB_REF_TYPE=branch GITHUB_REF_NAME=main GITHUB_REPOSITORY=test/kits)

publish "GitHub publishes two packages" 0 "alpha still" "${ON_GITHUB[@]}"
check "with provenance" asked "publish @test/alpha@1.1.0 --access public --provenance"
check "both are seen on npm" said "@test/still@2.0.0 is on npm"
# Each becomes visible at the third asking. One after the other that is four
# waits; together it is two.
check "npm is waited for once, for both together" waits 2
check "each is noted as published" noted "published still @test/still 2.0.0"

publish "GitLab publishes without provenance" 0 "" CI_COMMIT_TAG=alpha-v1.1.0
check "as before" asked "publish @test/alpha@1.1.0 --access public --provenance=false"

publish "a version npm has is skipped" 0 "alpha" "${ON_GITHUB[@]}" seen/@test_alpha@1.1.0
check "and said" said "@test/alpha@1.1.0 is already on npm"
check "nothing is sent" unsaid "=== publishing"
check "it is noted as there already" noted "already alpha @test/alpha 1.1.0"

publish "GitHub: a job npm does not trust fails the run" 1 "alpha still" "${ON_GITHUB[@]}" mode/alpha=needauth
check "naming the script for GitHub" said "scripts/trust-github.sh alpha"
check "and the run to start afterwards" said "gh workflow run publish.yml -R test/kits -f packages=alpha"
check "the other package is still published" said "@test/still@2.0.0 is on npm"
check "it is noted as a matter of trust" noted "trust alpha @test/alpha 1.1.0"
check "and the other as published" noted "published still @test/still 2.0.0"

publish "GitLab: the same failure names the other script" 1 "" CI_COMMIT_TAG=alpha-v1.1.0 mode/alpha=needauth
check "the script for GitLab" said "scripts/trust-gitlab.sh alpha"

publish "npm took it and does not show it within ten minutes: the run is red" 1 "alpha" "${ON_GITHUB[@]}" slow
check "and says which" said "@test/alpha@1.1.0 not visible on npm after 10 min"
check "it waited sixty times" waits 60
check "it is noted as sent, not as failed" noted "sent alpha @test/alpha 1.1.0"

publish "another run published it first: that is the aim, not a failure" 0 "alpha" "${ON_GITHUB[@]}" mode/alpha=duplicate
check "and said so" said "@test/alpha@1.1.0 is on npm: another run published it"
check "and noted as there" noted "already alpha @test/alpha 1.1.0"

publish "GitHub: a package that names another repository is stopped before npm" 1 "elsewhere" "${ON_GITHUB[@]}"
check "with what to change" said 'names github.com/test/kits (with "directory": "packages/elsewhere")'
check "npm is not asked" unsaid "=== publishing"
check "it is noted as failed" noted "failed elsewhere @test/elsewhere 3.0.0"

publish "a private package named by hand is refused" 1 "hidden" "${ON_GITHUB[@]}"
check "in a sentence" said "@test/hidden is private: it is not published"

[ "$fails" = 0 ] || { echo "$fails case(s) failed"; exit 1; }
echo "ci-publish.sh: every case as expected"
