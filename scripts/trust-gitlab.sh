#!/usr/bin/env bash
# Tell npm that .gitlab-ci.yml in gitlab.com/bitbaum/kits may publish a
# package: the job releases came from until 2026-12-28, kept while packages
# move to GitHub (scripts/trust-github.sh). Not for a new package any more.
#
#   scripts/trust-gitlab.sh <folder> [folder ...]
#
# What it does and why, in scripts/trust.sh.
exec "$(dirname "${BASH_SOURCE[0]}")/trust.sh" --to gitlab "$@"
