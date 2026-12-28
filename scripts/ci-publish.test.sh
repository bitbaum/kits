#!/usr/bin/env bash
# scripts/ci-publish.sh decides the same thing on both CIs: which packages a
# run publishes. Checked here on a small repository made for the purpose, with
# CI_PUBLISH_DRY=1, so nothing is installed and nothing reaches npm.
#
#   bash scripts/ci-publish.test.sh
set -euo pipefail
SCRIPT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/ci-publish.sh"
REPO="$(mktemp -d)"
trap 'rm -rf "$REPO"' EXIT

git -C "$REPO" init -q -b main
commit() { git -C "$REPO" add -A && git -C "$REPO" -c user.name=test -c user.email=test@example.invalid commit -q -m "$1" && git -C "$REPO" rev-parse HEAD; }
pkg() { mkdir -p "$REPO/packages/$1" && printf '{ "name": "@test/%s", "version": "%s", "private": %s }\n' "$1" "$2" "${3:-false}" >"$REPO/packages/$1/package.json"; }
pkg alpha 1.0.0; pkg hidden 1.0.0 true; pkg still 2.0.0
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

[ "$fails" = 0 ] || { echo "$fails case(s) failed"; exit 1; }
echo "ci-publish.sh: every case as expected"
