#!/usr/bin/env bash
# Fetch the fleet's way of telling the owner (bitbaum/fleet,
# scripts/ci/owner-alert.mjs; its SHARED.md, "Telling the owner") to the path
# given, at ONE pinned commit. It is called, not copied: what an issue and a
# message are allowed to do is decided there, once, for every repository.
#
#   scripts/fetch-owner-alert.sh <path>
#
# To take a newer one, change the commit here and run the tests
# (scripts/publish-report.test.mjs): this line is the only place it is named.
# The commit is the one that added the piece there (bitbaum/fleet#638).
set -euo pipefail
COMMIT=6795ac02f9ab95cc666f9c868e13135bbf0d993a
curl -fsSL --retry 3 --max-time 30 \
  "https://raw.githubusercontent.com/bitbaum/fleet/$COMMIT/scripts/ci/owner-alert.mjs" -o "${1:?where to put it}"
