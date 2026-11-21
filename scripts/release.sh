#!/usr/bin/env bash
# Release ONE package from this repo: raise its version, check it and every
# package that uses it, commit, tag, push. The tag reaching GitLab.com is what
# publishes it to npm (.gitlab-ci.yml) — no npm login on this machine.
#
#   scripts/release.sh <package-folder> <patch|minor|major|x.y.z>
#   scripts/release.sh --pending      # list packages whose version is not on npm yet
#
# Replaces the 7 release workflows each old package repo carried. Run it from
# a clean main. Needs a `gitlab` remote (the GitLab.com project that
# publishes): `git remote add gitlab git@gitlab.com:bitbaum/kits.git`.
#
# pnpm publish turns `workspace:^` into the real version range, so apps get
# ordinary semver dependencies.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

published() { npm view "$1@$2" version 2>/dev/null || true; }

if [ "${1:-}" = "--pending" ]; then
  for dir in packages/*/; do
    name=$(node -p "require('./${dir}package.json').name")
    ver=$(node -p "require('./${dir}package.json').version")
    [ -n "$(published "$name" "$ver")" ] || echo "$name@$ver is not on npm"
  done
  exit 0
fi

PKG="${1:?package folder, e.g. listkit}"; BUMP="${2:?patch|minor|major|x.y.z}"
DIR="packages/$PKG"
[ -f "$DIR/package.json" ] || { echo "no package at $DIR" >&2; exit 1; }
[ "$(git rev-parse --abbrev-ref HEAD)" = main ] || { echo "release from main" >&2; exit 1; }
[ -z "$(git status --porcelain)" ] || { echo "working tree is not clean" >&2; exit 1; }

git remote get-url gitlab >/dev/null 2>&1 || { echo "no 'gitlab' remote — see the top of this file" >&2; exit 1; }

NAME=$(node -p "require('./$DIR/package.json').name")
( cd "$DIR" && npm version "$BUMP" --no-git-tag-version >/dev/null )
VER=$(node -p "require('./$DIR/package.json').version")
[ -z "$(published "$NAME" "$VER")" ] || { echo "$NAME@$VER is already on npm" >&2; git checkout -- "$DIR/package.json"; exit 1; }
echo "releasing $NAME@$VER"

# The package and everything in this repo that depends on it.
pnpm install --frozen-lockfile=false >/dev/null
pnpm -r --workspace-concurrency=1 --filter "...$NAME" run verify

git add "$DIR/package.json" pnpm-lock.yaml
git commit --quiet -m "release($PKG): $VER"
git tag "$PKG-v$VER"
git push --quiet origin main "$PKG-v$VER"
git push --quiet gitlab main "$PKG-v$VER"
echo "tagged $NAME@$VER — waiting for GitLab to publish it"

# The release is not done until npm has it. GitLab's failure emails are off
# (they went to George's inbox and nobody read them: design-tokens 1.8.0 and
# bip-kit 0.11.0 sat unpublished on 2026-11-21), so the person releasing sees
# the result here. The project is public: no GitLab token needed.
TAG="$PKG-v$VER"
API="https://gitlab.com/api/v4/projects/bitbaum%2Fkits"
status=""
for _ in $(seq 1 60); do # 15 minutes at most
  status=$(curl -fsS "$API/pipelines?ref=$TAG&per_page=1" 2>/dev/null |
    node -e 'const p=JSON.parse(require("fs").readFileSync(0,"utf8"))[0]; console.log(p ? p.id + " " + p.status : "")' || true)
  case "${status#* }" in success | failed | canceled | skipped) break ;; esac
  sleep 15
done
pipeline="${status%% *}"
case "${status#* }" in
  success)
    echo "$NAME@$VER is on npm"
    ;;
  failed | canceled | skipped)
    echo "publishing $NAME@$VER FAILED: https://gitlab.com/bitbaum/kits/-/pipelines/$pipeline" >&2
    # The job's last lines, if GitLab answers; the link above is enough if not.
    job=$(curl -fsS "$API/pipelines/$pipeline/jobs" 2>/dev/null |
      node -e 'try { console.log(JSON.parse(require("fs").readFileSync(0,"utf8"))[0].id) } catch {}' || true)
    [ -z "$job" ] || { curl -fsSL "https://gitlab.com/bitbaum/kits/-/jobs/$job/raw" 2>/dev/null |
      sed 's/\x1b\[[0-9;]*[mK]//g' | grep -v '^section_' | tail -15 >&2 || true; }
    exit 1
    ;;
  *)
    echo "no result for $TAG after 15 minutes (pipeline: ${status:-none yet}); check before calling it released" >&2
    exit 1
    ;;
esac
