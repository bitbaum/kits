#!/usr/bin/env bash
# Release ONE package from this repo: raise its version, check it and every
# package that uses it, tag, publish to npm, push.
#
#   scripts/release.sh <package-folder> <patch|minor|major|x.y.z>
#   scripts/release.sh --pending      # list packages whose version is not on npm yet
#
# Replaces the 7 release workflows each old package repo carried. Run it from
# a clean main. Publishing needs an npm token with publish rights for the
# package, in ~/.npmrc or NPM_TOKEN; the token is never printed.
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

if [ -n "${NPM_TOKEN:-}" ]; then
  export NPM_CONFIG_USERCONFIG="$(mktemp)"; trap 'rm -f "$NPM_CONFIG_USERCONFIG"' EXIT
  printf '//registry.npmjs.org/:_authToken=%s\n' "$NPM_TOKEN" > "$NPM_CONFIG_USERCONFIG"
fi
who=$(npm whoami 2>/dev/null) || { echo "npm is not logged in — set NPM_TOKEN or run npm login" >&2; exit 1; }
echo "npm: publishing as $who"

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
( cd "$DIR" && pnpm publish --no-git-checks --access public )
git push --quiet origin main "$PKG-v$VER"
echo "released $NAME@$VER"
