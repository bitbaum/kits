#!/usr/bin/env bash
# Once per package, ever: tell npm that .gitlab-ci.yml in the GitLab project
# may publish it. One npm sign-in with the security key covers the whole run
# (tick "do not challenge for 5 minutes" when npm asks).
#
#   GITLAB_PROJECT=<namespace>/kits scripts/trust-gitlab.sh [folder ...]
#
# Without folders it does every package in packages/. A package that already
# trusts something is reported and left alone (revoke first to change it:
# `npm trust list <name>`, `npm trust revoke <name> --id=<id>`).
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
PROJECT="${GITLAB_PROJECT:?set GITLAB_PROJECT, e.g. bitbaum/kits}"
# `npm trust` needs npm >= 11.15, and returned 400 on 11.x for us (2026-10): use 12.
NPM=(npx -y npm@12)

folders=("$@")
[ ${#folders[@]} -gt 0 ] || folders=($(ls packages))

ok=0; failed=()
for f in "${folders[@]}"; do
  name=$(node -p "require('./packages/$f/package.json').name")
  if "${NPM[@]}" trust gitlab "$name" --file .gitlab-ci.yml --project "$PROJECT" --allow-publish --yes; then
    echo "trusted  $name"; ok=$((ok + 1))
  else
    echo "FAILED   $name"; failed+=("$name")
  fi
  sleep 2
done
echo "trusted $ok, failed ${#failed[@]}${failed:+: ${failed[*]}}"
[ ${#failed[@]} -eq 0 ]
