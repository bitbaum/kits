#!/usr/bin/env bash
# Publish to npm what this CI run is for. One script for both CIs that may
# publish a package: GitHub Actions (.github/workflows/publish.yml), where
# releases come from since 2026-12-28, and GitLab CI (.gitlab-ci.yml), which
# stays until every package trusts the GitHub workflow.
#
#   a tag `<folder>-v<version>`  → that one package (scripts/release.sh's way)
#   a push to main               → every package whose package.json version
#                                  changed in the push
#   a run by hand, GitHub only   → the folders it names, each at the version
#                                  its package.json has now (a release whose
#                                  publish failed, or one whose trust has
#                                  just moved)
#
# A version already on npm is skipped, so a tag and a main push for the same
# release cannot publish twice, and neither can the two CIs. An unchanged
# version is never published from main: an old release that failed (bip-kit
# 0.11.0) is not re-fired by an unrelated merge; it gets its tag, a run by
# hand, or a new version.
#
# No npm token anywhere: npm trusts the job itself (trusted publishing), one
# package at a time (scripts/trust-github.sh, scripts/trust-gitlab.sh).
set -euo pipefail

published() { [ -n "$(npm view "$1@$2" version 2>/dev/null)" ]; }

# Which CI this is, and its own words for the three things read here.
if [ "${GITHUB_ACTIONS:-}" = true ]; then
  CI=github
  TAG=""
  [ "${GITHUB_REF_TYPE:-}" = tag ] && TAG="${GITHUB_REF_NAME:-}"
  # publish.yml hands these over: the push event's `before`, and the folders
  # typed into a run by hand.
  BEFORE="${PUBLISH_BEFORE:-}"
  NAMED="${PUBLISH_PACKAGES:-}"
  # The repository field names GitHub, so npm can sign where a version was built.
  PROVENANCE=(--provenance)
else
  CI=gitlab
  TAG="${CI_COMMIT_TAG:-}"
  BEFORE="${CI_COMMIT_BEFORE_SHA:-}"
  NAMED=""
  # Off: npm rejects it while package.json `repository` names GitHub, not the
  # GitLab project. The env var does not turn it off; the flag does.
  PROVENANCE=(--provenance=false)
fi

manifest() { node -p "require('./packages/$1/package.json').$2"; }

# What became of each package, one line each, for the job that tells the
# owner (scripts/publish-report.mjs): published, already (on npm), trust (npm
# does not trust this job for it), sent (npm took it and does not show it
# yet), failed (anything else). Written only when the workflow names a file
# for it.
note() { [ -z "${PUBLISH_RESULT:-}" ] || printf '%s\t%s\t%s\t%s\n' "$1" "$2" "$3" "$4" >>"$PUBLISH_RESULT"; }

targets=()
if [ -n "$NAMED" ]; then
  for folder in $NAMED; do
    [[ "$folder" =~ ^[a-z0-9][a-z0-9-]*$ ]] && [ -f "packages/$folder/package.json" ] || {
      echo "no package at packages/$folder"; exit 1; }
    targets+=("$folder $(manifest "$folder" version)")
  done
elif [ -n "$TAG" ]; then
  targets+=("${TAG%-v*} ${TAG##*-v}")
else
  if [ -z "$BEFORE" ] || [ "$BEFORE" = 0000000000000000000000000000000000000000 ]; then
    echo "no previous commit for this push (new branch?) — publishing nothing"; exit 0
  fi
  git cat-file -e "$BEFORE^{commit}" 2>/dev/null || git fetch -q --depth 50 origin "$BEFORE" || {
    echo "cannot read $BEFORE — publishing nothing; tag the release instead"; exit 0; }
  for f in $(git ls-tree -r --name-only HEAD -- packages | grep -E '^packages/[^/]+/package\.json$'); do
    folder="${f#packages/}"; folder="${folder%/package.json}"
    new=$(node -p "require('./$f').version")
    # A package new in this push has no package.json at BEFORE: git exits 128,
    # and under pipefail that killed the whole run (datakit, 2026-11-28).
    old=$({ git show "$BEFORE:$f" 2>/dev/null || true; } | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{console.log(JSON.parse(s).version||"")}catch{console.log("")}})')
    priv=$(node -p "require('./$f').private === true")
    [ "$new" != "$old" ] && [ "$priv" = false ] && targets+=("$folder $new")
  done
fi
[ ${#targets[@]} -gt 0 ] || { echo "no package version changed — nothing to publish"; exit 0; }
# CI_PUBLISH_DRY=1: say what would be published, publish nothing (a local
# check, and scripts/ci-publish.test.sh).
if [ -n "${CI_PUBLISH_DRY:-}" ]; then
  for t in "${targets[@]}"; do echo "would publish $t ($CI, ${PROVENANCE[*]})"; done
  exit 0
fi

# Trusted publishing needs npm >= 11.5.1; pin the major, take its latest.
npm install -g npm@11 >/dev/null && npm --version
corepack enable

rc=0
sent=()
for t in "${targets[@]}"; do
  PKG="${t% *}"; VER="${t#* }"; DIR="packages/$PKG"
  [[ "$PKG" =~ ^[a-z0-9][a-z0-9-]*$ ]] && [ -f "$DIR/package.json" ] || { echo "no package at $DIR"; note failed "$PKG" "" "$VER"; rc=1; continue; }
  NAME=$(manifest "$PKG" name)
  [ "$(manifest "$PKG" version)" = "$VER" ] || { echo "$DIR/package.json is not $VER"; note failed "$PKG" "$NAME" "$VER"; rc=1; continue; }
  [ "$(manifest "$PKG" 'private === true')" = false ] || { echo "$NAME is private: it is not published"; note failed "$PKG" "$NAME" "$VER"; rc=1; continue; }
  if published "$NAME" "$VER"; then echo "$NAME@$VER is already on npm"; note already "$PKG" "$NAME" "$VER"; continue; fi
  if [ "$CI" = github ]; then
    # npm refuses a publish from GitHub whose package.json names another
    # repository, with an error that does not say so. Say it here, before.
    URL=$(node -p "(r => (typeof r === 'string' ? r : (r && r.url) || ''))(require('./$DIR/package.json').repository)")
    case "$URL" in
      *"github.com/$GITHUB_REPOSITORY" | *"github.com/$GITHUB_REPOSITORY.git") ;;
      *) echo "$NAME: package.json \"repository\" is \"$URL\". npm publishes from here only when it names github.com/$GITHUB_REPOSITORY (with \"directory\": \"$DIR\")."
         note failed "$PKG" "$NAME" "$VER"; rc=1; continue ;;
    esac
  fi
  echo "=== publishing $NAME@$VER"
  (
    set -e
    pnpm install --frozen-lockfile --filter "$NAME..."
    # A package with no build step (design-tokens ships its sources) skips it;
    # without --if-present pnpm exits 1 and every such release failed, unseen,
    # from 2026-11-21 (design-tokens 1.8.0, 1.9.0).
    pnpm --filter "$NAME" run --if-present build
    # pnpm pack writes the real versions in for `workspace:^`; npm publishes the
    # tarball, because npm is what speaks trusted publishing.
    rm -rf /tmp/pkg && mkdir -p /tmp/pkg && (cd "$DIR" && pnpm pack --pack-destination /tmp/pkg)
    npm publish /tmp/pkg/*.tgz --access public "${PROVENANCE[@]}" 2>&1 | tee /tmp/publish.log
  ) || {
    # Two runs for one release (its tag and its push) may both get here: the
    # one that comes second is told the version is there, which is the aim.
    if grep -q 'cannot publish over the previously published versions' /tmp/publish.log 2>/dev/null; then
      echo "$NAME@$VER is on npm: another run published it"; note already "$PKG" "$NAME" "$VER"; continue
    fi
    echo "$NAME@$VER: publish failed"
    why=failed
    # ENEEDAUTH here is never a login problem: npm has no trust for this job on
    # this package (it still trusts the other CI, or none). Say the fix, and
    # name the script for the CI this is.
    if grep -q ENEEDAUTH /tmp/publish.log 2>/dev/null; then
      why=trust
      echo "FIX: npm does not trust this ${CI} job for $NAME. On the laptop, in kits:"
      echo "       scripts/trust-${CI}.sh $PKG    (one security-key tap)"
      if [ "$CI" = github ]; then
        echo "     then: gh workflow run publish.yml -R $GITHUB_REPOSITORY -f packages=$PKG"
        echo "     Until then .gitlab-ci.yml still publishes it, while $NAME trusts that job."
      else
        echo "     then re-run this job, or push the tag $PKG-v$VER."
      fi
    fi
    note "$why" "$PKG" "$NAME" "$VER"; rc=1; continue; }
  sent+=("$NAME $VER $PKG")
done
# npm answers "being processed" first; a version shows up within minutes.
# Waited for once, for all of them together: one after the other, four
# packages kept a run busy for 17 minutes, and the release pushed meanwhile
# waited behind it (2026-12-28). Ten minutes: five were not enough for
# chatkit 0.71.0 the same day, which was there a little later.
for i in $(seq 1 60); do
  [ ${#sent[@]} -gt 0 ] || break
  still=()
  for s in "${sent[@]}"; do
    read -r name ver pkg <<<"$s"
    if published "$name" "$ver"; then echo "$name@$ver is on npm"; note published "$pkg" "$name" "$ver"; else still+=("$s"); fi
  done
  sent=("${still[@]}")
  [ ${#sent[@]} -eq 0 ] || sleep 10
done
for s in "${sent[@]}"; do
  read -r name ver pkg <<<"$s"
  # npm took it. That it is not shown yet is not a failed publish, and is
  # noted as its own thing: the job that tells the owner waits for it longer.
  echo "$name@$ver not visible on npm after 10 min"; note sent "$pkg" "$name" "$ver"; rc=1
done
exit $rc
