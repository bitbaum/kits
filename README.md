# bitbaum kits

The bitbaum packages, in one repository. Each package keeps its own name,
version, changelog and history — only the address of the source moved.

| Package | Version at the move | Folder |
|---|---|---|
| `@bitbaum/accountkit` | 0.32.1 | `packages/accountkit` |
| `@bitbaum/adminkit` | new here, 0.1.0 | `packages/adminkit` |
| `@bitbaum/ai-kit` | 1.31.0 | `packages/ai-kit` |
| `@bitbaum/bip-kit` | 0.10.0 | `packages/bip-kit` |
| `@bitbaum/chartkit` | 0.8.0 | `packages/chartkit` |
| `@bitbaum/chatkit` | 0.45.0 | `packages/chatkit` |
| `@bitbaum/datakit` | new here, 0.1.0 | `packages/datakit` |
| `@bitbaum/design-tokens` | 1.7.1 | `packages/design-tokens` |
| `@bitbaum/geo-kit` | 0.8.0 | `packages/geo-kit` |
| `@bitbaum/langkit` | new here; first published as 0.2.0 | `packages/langkit` |
| `@bitbaum/learnkit` | new here, 0.1.0; private until its name is agreed | `packages/learnkit` |
| `@bitbaum/limitkit` | 0.2.1 | `packages/limitkit` |
| `@bitbaum/listkit` | 0.2.2 | `packages/listkit` |
| `@bitbaum/mail-kit` | 0.4.0 | `packages/mail-kit` |
| `@bitbaum/paykit` | 0.3.0 | `packages/paykit` |
| `@bitbaum/sciencekit` | new here, 0.1.0 | `packages/sciencekit` |
| `@bitbaum/searchkit` | 0.2.3 | `packages/searchkit` |
| `@bitbaum/sitekit` | 0.7.0 | `packages/sitekit` |
| `@bitbaum/soundkit` | 0.3.0 | `packages/soundkit` |
| `@bitbaum/speechkit` | 1.0.1 | `packages/speechkit` |
| `@bitbaum/threadkit` | 0.1.2 | `packages/threadkit` |
| `@bitbaum/voicekit` | new here, 0.1.0; private until a first npm publish | `packages/voicekit` |
| `@bitbaum/whenkit` | 0.3.3 | `packages/whenkit` |
| `@bitbaum/writingkit` | 0.4.0 | `packages/writingkit` |

## Working here

```bash
pnpm install                 # once, at the root — installs every package
pnpm verify                  # every package's own checks, one after another
pnpm verify:changed          # only packages changed since origin/main, and what depends on them
cd packages/chatkit && pnpm run verify   # one package
```

Packages that use each other are linked from source (`workspace:^`), so a
change to chatkit is checked against writingkit in the same change. On
release, pnpm writes the real version range in.

History: every package's full commit history was carried over
(`git log packages/<name>`); old release tags are prefixed with the package
name, e.g. `chatkit-v0.45.0`.

The browser checks (accountkit, adminkit, chartkit, chatkit, whenkit, writingkit) need
Playwright's Chromium: `pnpm --dir packages/chartkit exec playwright install chromium-headless-shell chromium`.

## Checks and releases

- **Every change** is a pull request on GitHub (bitbaum/kits; Gitea keeps an
  automatic copy). GitHub checks it (`.github/workflows/ci.yml` runs
  `verify:changed`: the packages the pull request touches and those that
  depend on them), and a green one is merged by the merge bridge.
- **A release is a merged version bump.** Raise the package's `version` (and
  its CHANGELOG) in the pull request. The merge's push starts
  `.github/workflows/publish.yml`, and `scripts/ci-publish.sh` publishes every
  package whose version that push changed, through npm's trusted publishing:
  no npm login or token anywhere, no command to run, no laptop. Each version
  is signed with where it was built (provenance). A version already on npm is
  skipped.
- **From GitHub, since 2026-12-28; from GitLab until a package has moved.**
  npm trusts a CI job package by package. A package publishes from GitHub
  once the owner has run `scripts/trust-github.sh` for it; until then it
  still trusts the GitLab job (`.gitlab-ci.yml`, fed by Gitea's mirror), which
  runs the same script and publishes it some twenty minutes after the merge.
  The two cannot publish one version twice. `.gitlab-ci.yml` and the mirror
  retire once every package trusts GitHub.
- **Moving a package is one command, one tap of the security key, and under
  a minute**, right before it releases. With no argument the script takes the
  packages whose version is not on npm yet. It says how many before it asks
  for the key, asks once (tick "skip for 5 minutes"), and then makes one call
  for each package. The second line publishes them:

  ```sh
  scripts/trust-github.sh
  gh workflow run publish.yml -R bitbaum/kits -f packages="bip-kit sitekit"
  ```

  Everything that needs no key happens before the sign-in: which packages are
  waiting is read from the registry in about two seconds, and npm 12 is
  fetched once and kept (the first run on a computer spends some fifteen
  seconds on that, before the key). The first run of this on 2026-12-28 took
  nine minutes and asked for the key many times; that is what the order of
  work is for. If npm asks again all the same, the run stops, says which
  packages are done, and the same command then does only the rest.

  The timing matters: npm drops a new trust that has not published within 2
  days, so `scripts/trust-github.sh --all` is for a day on which every
  package is released. What a package trusted before is left in place, and
  nothing is taken away without `--only` (`scripts/trust.sh` says the rest).
  Once per computer, before any of it: `npx -y npm@12 login --auth-type=web`.
- **When a package does not reach npm, the owner is told.** The publish run
  keeps one issue, "A package did not reach npm", that lists each stuck
  version with the line to run, and sends one message with one button when
  that list changed; the issue closes by itself when everything on it is on
  npm (`scripts/publish-report.mjs`). The issue and the message follow the
  fleet's rules, called from there and not copied
  (`scripts/fetch-owner-alert.sh`). No timer watches for it. The message
  needs the org's two Telegram secrets to be shared with this repository;
  without them the issue is still written and the job says that nobody was
  told.
- **By hand, still:** `scripts/release.sh listkit patch` raises the version,
  checks the package and its dependents, tags `listkit-v0.2.3` and pushes the
  tag; the tag publishes that one package. A version that a merge did not
  change (one whose publish failed) needs no tag: the `gh workflow run` line
  above publishes the version a package has now. Versions not on npm yet are
  listed by `scripts/trust-github.sh --list`, with no sign-in.
- **The one case that always needs the owner: a brand-new package**, because
  npm trusts only a package that already exists. Avoid it: a new kit starts
  as a subpath export of the nearest existing package
  (`@bitbaum/adminkit/metrics` did), which releases with no sign-in, and
  becomes its own package only once it has settled. When one is needed, it is
  the same command: `scripts/trust-github.sh <folder>` publishes the first
  version from that computer if npm has never seen the package, and then
  trusts the GitHub workflow.
