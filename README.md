# bitbaum kits

The bitbaum packages, in one repository. Each package keeps its own name,
version, changelog and history — only the address of the source moved.

| Package | Version at the move | Folder |
|---|---|---|
| `@bitbaum/accountkit` | 0.32.1 | `packages/accountkit` |
| `@bitbaum/ai-kit` | 1.31.0 | `packages/ai-kit` |
| `@bitbaum/bip-kit` | 0.10.0 | `packages/bip-kit` |
| `@bitbaum/chartkit` | 0.8.0 | `packages/chartkit` |
| `@bitbaum/chatkit` | 0.45.0 | `packages/chatkit` |
| `@bitbaum/design-tokens` | 1.7.1 | `packages/design-tokens` |
| `@bitbaum/geo-kit` | 0.8.0 | `packages/geo-kit` |
| `@bitbaum/limitkit` | 0.2.1 | `packages/limitkit` |
| `@bitbaum/listkit` | 0.2.2 | `packages/listkit` |
| `@bitbaum/mail-kit` | 0.4.0 | `packages/mail-kit` |
| `@bitbaum/paykit` | 0.3.0 | `packages/paykit` |
| `@bitbaum/searchkit` | 0.2.3 | `packages/searchkit` |
| `@bitbaum/sitekit` | 0.7.0 | `packages/sitekit` |
| `@bitbaum/speechkit` | 1.0.1 | `packages/speechkit` |
| `@bitbaum/threadkit` | 0.1.2 | `packages/threadkit` |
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

The browser checks (accountkit, chartkit, chatkit, whenkit, writingkit) need
Playwright's Chromium: `pnpm --dir packages/chartkit exec playwright install chromium-headless-shell chromium`.

## Checks and releases

- **Every change** is a pull request on GitHub (bitbaum/kits; Gitea keeps an
  automatic copy). The forge merge check (`forge/verify`) runs the root
  `verify` — every package's own checks — on the merge result, then merges.
- **A release** is one command, from a clean main:
  `scripts/release.sh listkit patch` — raises the version, checks the
  package and its dependents, tags `listkit-v0.2.3` and pushes the tag to
  GitHub and to GitLab.com. GitLab's `.gitlab-ci.yml` publishes it to npm
  through npm's trusted publishing: no npm login or token anywhere. GitLab is
  used for that one job because npm accepts only GitHub Actions (off for the
  org since 2026-11-15), GitLab.com and CircleCI as publishers.
- **A package that has published from GitLab once keeps its trust**, and
  releasing it never needs npm again. `npm view <name>@<version> _npmUser.name`
  says `GitLab CI/CD` for a version published this way.
- **The one case that does: a brand-new package.** npm only trusts a package
  that already exists, and a new trust expires unless it publishes within 2
  days. So, once: publish the first version, then
  `scripts/trust-gitlab.sh <folder>` (one npm sign-in with the security key;
  tick "skip for 5 minutes" and several folders go through on one tap), then
  release with `scripts/release.sh` within 2 days. npm keeps one trust per
  package: the script replaces an older (GitHub) entry instead of failing.
  `scripts/release.sh --pending` lists versions not on npm yet.
- **Push release tags one at a time.** GitLab starts no pipeline for any tag
  when a single push carries more than four tags (2026-11-21: 14 tags in one
  push published one package). `release.sh` pushes one tag per release; when
  releasing several by hand, push each tag on its own.
- **A failed publish says why in its job log** (public:
  `https://gitlab.com/bitbaum/kits/-/jobs/<id>/raw`). `ENEEDAUTH` means npm has
  no GitLab trust for that package: run `scripts/trust-gitlab.sh <folder>`.
