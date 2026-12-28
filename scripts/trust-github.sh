#!/usr/bin/env bash
# Tell npm that .github/workflows/publish.yml of github.com/bitbaum/kits may
# publish a package. One sign-in with the security key for the whole run.
#
#   scripts/trust-github.sh                  # the packages with a version waiting
#   scripts/trust-github.sh <folder> [...]   # these packages
#   scripts/trust-github.sh --all            # every package
#
# What it does and why, in scripts/trust.sh.
exec "$(dirname "${BASH_SOURCE[0]}")/trust.sh" --to github "$@"
