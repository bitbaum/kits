# @bitbaum/design-tokens

The design **single source of truth** for OrangeCat, Loki and Solon.

One file — [`tokens.css`](./tokens.css) — defines every colour, typeface, weight,
tracking, radius and shared primitive the three products use. They import it.
Nothing is copied.

## Why

These tokens used to be hand-copied into three repos, and they drifted. Solon's
`globals.css` carried a comment claiming its tokens matched OrangeCat's while
sharing **zero** names or values with it — so the three products looked like
three different companies. Copies drift; imports cannot.

## Retheming the entire stack

1. Edit the block marked `▼▼▼ THE KNOBS ▼▼▼` in `tokens.css` for a retheme, or update the optional `composition.css` contract for interface improvements.
2. Raise the version in this package's `package.json`, with its entry in `CHANGELOG.md`; submit a PR and pass CI.
3. The merge is the release: the push to main publishes every package whose version it changed, through `scripts/ci-publish.sh` at the root of the repository (its README, "Checks and releases"). No tag and no request file is needed, and a version already on npm is skipped.
4. Confirm the version is on npm (`npm view @bitbaum/design-tokens version`) before saying it is released.
5. Upgrade consumers to the published npm version; run their frozen-lockfile CI.

Changing the display typeface is **one line**:

```css
--font-display: 'Instrument Serif', Georgia, serif;
--font-display-weight: 400; /* the face's weight lives WITH the face */
--tracking-display: -0.015em; /* and so does its tracking */
```

## Install

```jsonc
// package.json
"@bitbaum/design-tokens": "^1.2.0"
```

```tsx
// app/layout.tsx — import BEFORE the app's own globals.css
import '@bitbaum/design-tokens/tokens.css';
import './globals.css';
```

```js
// tailwind.config.js (v3)
module.exports = {
  presets: [require('@bitbaum/design-tokens/tailwind-preset')],
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
};
```

Tailwind v4 apps consume `tokens.css` through `@theme`; the variable names are
identical, so both paths stay in sync.

## Optional cross-product composition grammar

The **brand tokens** above intentionally belong to OrangeCat/Loki/Solon.
Their shared palette should never be imposed on unrelated products or
customer websites.

For spacing, control sizing, visual rhythm and interaction _decisions_,
`composition.css` is an opt-in, namespaced layer. It defines no fonts, brand
colours, body style or global reset.

```tsx
// App Router — load AFTER the app's CSS reset and BEFORE product CSS modules.
// The shared classes intentionally use :where() specificity, so importing
// them before a later universal '*' padding reset would erase their padding.
import './globals.css';
import '@bitbaum/design-tokens/composition.css';
```

```tsx
<main className="bb-frame">
  <div className="bb-stack" style={{ '--bb-stack-gap': '1.5rem' }}>
    <div className="bb-measure">A product-specific headline and description</div>
    <div className="bb-actions">
      <a className="bb-button bb-button--primary" href="/start">
        Get started
      </a>
      <a className="bb-button bb-button--secondary" href="/method">
        Read the method
      </a>
    </div>
  </div>
</main>
```

Map only the small seam of **semantic** CSS roles once in each app:

```css
:root {
  --bb-action-bg: var(--color-action);
  --bb-action-fg: var(--color-on-action);
  --bb-control-bg: var(--color-surface);
  --bb-control-fg: var(--color-text);
  --bb-line: var(--color-border);
  --bb-muted: var(--color-text-muted);
  --bb-focus: var(--color-focus);
}
```

The exported grammar includes `bb-frame`, `bb-measure`, `bb-section`,
`bb-stack`, `bb-cluster`, `bb-grid`, `bb-actions`,
`bb-choice-row`, `bb-list`, `bb-keyline`, `bb-tabular`,
`bb-control`, `bb-button`, and `bb-skip`.

It guarantees 44px controls, visible focus, responsive equal-cell choices,
and reduced-motion support. Apps own typography, colours, spacing adjustments,
components and their content. Do **not** render all information as cards: the
grammar deliberately offers whitespace and hairline lists.

**Release contract:** the composition subpath is in every version from
`1.2.0` on, which is on npm; `1.1.0` does **not** include it. Existing
`tokens.css` consumers do not change appearance by opting out.

## The contract

Components declare **intent**, never mechanics.

| Do                            | Don't                       | Why                                                                                                                             |
| ----------------------------- | --------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `className="font-display"`    | `font-['Instrument_Serif']` | the face is not a component's business                                                                                          |
| `className="font-display"`    | `font-display font-bold`    | the display face has **one weight**; a synthesized bold looks cheap                                                             |
| `className="bg-surface-base"` | `bg-[#1c1c1c]`              | retheming must not require finding hex codes                                                                                    |
| `className="text-accent"`     | `text-[#ff5c00]`            | one action colour, one definition                                                                                               |
| `bg-accent text-on-accent`    | `bg-accent text-white`      | white on the default orange is **3.10:1** and fails AA; the paired ink is 6.10:1 (a brand theme brings its own pair, see below) |
| `className="tabular"`         | —                           | numbers that change in place must not jitter                                                                                    |
| `font-display` at ≥`text-2xl` | `font-display text-lg`      | below 24px the high-contrast serif reads _lighter_ than the body sans and hierarchy inverts                                     |
| `className="wordmark"`        | `font-display` on the logo  | uppercase + open tracking is the one small size a display serif survives                                                        |

Enforce it in each repo's design gate so drift fails the build rather than
shipping quietly.

## Typefaces

Self-hosted (latin + latin-ext), no runtime requests to Google:

| Role    | Face             | Weights          | Carries                                |
| ------- | ---------------- | ---------------- | -------------------------------------- |
| display | Instrument Serif | 400 only         | headlines, wordmarks                   |
| sans    | Inter            | 400–700 variable | all UI and body text                   |
| mono    | IBM Plex Mono    | 400, 500         | addresses, signatures, hashes, tallies |

All three are SIL Open Font License.

### Faces for generated images (`next/og`)

Given no `fonts`, next/og's `ImageResponse` draws with the Geist Regular it
bundles, and for any character no font covers it asks `fonts.googleapis.com`
(and `cdn.jsdelivr.net` for emoji) while the image is drawn: a build that
prerenders an image, or a server that draws one, then depends on Google, and
offline an emoji fails the whole image. Pass the faces from here instead:

```tsx
import { ogFonts, ogText } from '@bitbaum/design-tokens/og';

return new ImageResponse(<Card title={ogText(post.title)} />, {
  ...size,
  fonts: await ogFonts(),
});
```

- `ogFonts()` is Geist 400, the face next/og would have used, so the image is
  unchanged. `ogFonts('inter:400,600')` or `ogFonts('inter')` (every weight
  shipped) names others; each font is named after its family, and a
  `fontFamily` no font has falls back to the first.
- `ogText(text, ...specs)` leaves out what none of the faces draws: a word
  missing a letter (another script) whole, an emoji or symbol on its own. Use
  it on text the image does not control, such as a name or a title from a
  database.
- For such text, pass Inter after Geist: `ogFonts('geist', 'inter:400')` and
  `ogText(text, 'geist', 'inter:400')`. Satori draws with Geist and takes what
  Geist lacks (Greek, Vietnamese, ₿, ✓, many arrows) from Inter, without a
  fetch; what Geist draws looks as before.
- The renderer reads neither WOFF2 nor variable fonts, so these are static
  instances stored as WOFF in JS modules (`og/faces/`): any runtime (edge or
  Node) and any bundler imports them, and a route loads only the faces it
  names. Shipped: Geist 400, Inter 400 and 600. A face it lacks is added to
  `OG_FACES` in `scripts/og-fetch-fonts.mjs` and released, never fetched.

### Faces for Next apps (`next/font/local`)

`next/font/google` downloads its faces during `next build`, so a build fails
whenever Google Fonts does not answer. The faces the fleet's apps use ship in
`fonts/<face>/` instead, each beside its `OFL.txt`, and
[`fonts/faces.json`](./fonts/faces.json) lists every file with the subset,
style, weight range, `unicode-range` and SHA-256 Google serves it under:

| Face (slug)                               | Weights           | Styles         | Subsets                                                                |
| ----------------------------------------- | ----------------- | -------------- | ---------------------------------------------------------------------- |
| Inter (`inter`)                           | 100–900 variable  | normal         | latin, latin-ext, cyrillic, cyrillic-ext, greek, greek-ext, vietnamese |
| Space Grotesk (`space-grotesk`)           | 300–700 variable  | normal         | latin, latin-ext, vietnamese                                           |
| IBM Plex Mono (`ibm-plex-mono`)           | 400, 500, 600     | normal         | latin, latin-ext, cyrillic, cyrillic-ext, vietnamese                   |
| Fraunces (`fraunces`)                     | 100–900 variable  | normal, italic | latin, latin-ext, vietnamese                                           |
| Cormorant Garamond (`cormorant-garamond`) | 300–700 variable  | normal, italic | latin, latin-ext, cyrillic, cyrillic-ext, vietnamese                   |
| DM Sans (`dm-sans`)                       | 100–1000 variable | normal         | latin, latin-ext                                                       |
| Geist (`geist`)                           | 100–900 variable  | normal         | latin, latin-ext, cyrillic, cyrillic-ext, vietnamese                   |
| Geist Mono (`geist-mono`)                 | 100–900 variable  | normal         | latin, latin-ext, cyrillic, cyrillic-ext, symbols2, vietnamese         |
| JetBrains Mono (`jetbrains-mono`)         | 100–800 variable  | normal         | latin, latin-ext, cyrillic, cyrillic-ext, greek, vietnamese            |
| Montserrat (`montserrat`)                 | 100–900 variable  | normal         | latin, latin-ext, cyrillic, cyrillic-ext, vietnamese                   |

`next/font` takes only literal options in the calling module, and one call
carries one `unicode-range`, so an app gets its font module from a command
rather than from a helper:

```bash
pnpm exec design-tokens-next-fonts src/app/fonts.ts \
  'sans=inter;variable=--font-inter' \
  'display=space-grotesk;weight=500,700;variable=--font-space-grotesk'
```

```tsx
// app/layout.tsx
import { display, sans } from './fonts';
<html className={`${sans.variable} ${display.variable}`}>
```

Keys after the face: `weight=` (default: the whole range), `style=` (default
`normal`), `variable=`, `subsets=` (default: all shipped), `preload=` (default
`latin`; `none`), `display=` (default `swap`), `hinting=on` (the TrueType-hinted
files in `fonts/<face>/hinted/`, which Google serves a current Chrome on Windows
or Linux; the default is the unhinted ones `next/font/google` downloaded). It writes one `localFont` call
per subset, in Google's order: the same files, weights, styles, ranges and
preloads `next/font/google` produced, formatted with the app's own prettier.
The first lines of the file are the command that wrote it; add `--check` to
fail when the file and the package disagree. Two things differ from Google, and
neither changes a rendered page: the family is named after the export (Turbopack
ignores a `font-family` declaration in `.variable`), and the fallback face is
measured from the file instead of Google's table.

`node scripts/fetch-fonts.mjs` (maintainers only, never in a build) is how the
files got here: it asks Google exactly what `next/font/google` asks, with its
user agent.

### Why a serif

Every AI and infrastructure company competes inside the same dark-canvas
grotesque convention, where the winner is whoever has the largest design budget.
A high-contrast serif exits that comparison: it reads institutional rather than
startup, which is exactly right for a stack whose product is _legitimacy_ —
signed votes, verifiable treasuries, an append-only audit trail.

---

Part of **[bitbaum](https://bitbaum.orangecat.ch)** — AI-native products on open
infrastructure, built in Zürich. Every package here lists the apps that use it:
**[which apps use design-tokens](https://bitbaum.orangecat.ch/packages/#design-tokens)**.

## The brand contract: a product's name, written once

Renaming or rebranding a product is an edit to one file. Its name, domain and
promise are one `defineBrand` object; everything that shows them is derived:

```ts
// src/config/brand.ts: the only place the name is typed
import { defineBrand } from '@bitbaum/design-tokens/brand';

export const brand = defineBrand({
  name: 'OrangeCat',
  slug: 'orangecat', // data-brand, MARKS key, repo name
  domain: 'orangecat.ch',
  promise: 'Turn who you are into income.',
  promiseHow: 'Make something, share one link, and get paid in Bitcoin.',
  url: process.env.NEXT_PUBLIC_SITE_URL, // optional; defaults to https://<domain>
  contactEmail: 'cato@orangecat.ch',
});
```

| Where it shows                                                      | Read it from                                                                |
| ------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| Header and footer (`@bitbaum/sitekit` `SiteMasthead`, `SiteFooter`) | `chrome={brandChrome(brand)}`                                               |
| Root layout title template, description, share card                 | `export const metadata = brandMetadata(brand)`                              |
| A page title                                                        | `brand.title('Pricing')` → `Pricing · OrangeCat`                            |
| Colour                                                              | `<html {...brandHtmlAttributes(brand)}>` → `data-brand`, see "Brand themes" |
| Logo                                                                | `brand.mark` (MARKS[slug], or null), see "Marks"                            |
| Mail sender                                                         | `brand.emailFrom()` → `OrangeCat <notifications@orangecat.ch>`              |
| Translated text                                                     | the message says `{brand}`; pass `brandMessageValues(brand)`                |

`defineBrand` validates once and names every problem at once (`BrandError`).

### The check that keeps it true

`design-tokens-brand-check` counts the name typed anywhere else (code and
messages in `src`, `app`, `components`, `lib`, `messages`, `i18n`, `emails`;
not comments, tests or the brand file) against a baseline in package.json:

```json
"bitbaum": { "brand": { "file": "src/config/brand.ts", "baseline": 0 } },
"scripts": { "verify": "… && design-tokens-brand-check" }
```

A rise fails. A fall also fails until it is recorded (`--update`), so the
ratchet only tightens. `--list` prints every occurrence as `file:line`. A new
product starts at 0. An existing one records its current count when it
adopts the contract, then lowers it whenever it touches those files.
`ignore` takes path prefixes for text that must name the product literally,
such as signed legal terms.
`scan` names folders of the product's own to look in as well (a static app
beside the Next one, written content), and `extensions` kinds of file besides
code and JSON, such as `html` and `md`.

## Brand themes

`:root` is OrangeCat's and Loki's orange (`--public-accent: #ff5c00`, label
`--on-accent` near-black). A product with its own accent puts
`data-brand="<slug>"` on `<html>`, next to `class="dark"` if it pins a theme:

```tsx
<html lang="en" className="dark" data-brand="solon">
```

A brand sets only what differs (`--public-accent`, `--on-accent`,
`--accent-hover`; `.dark[data-brand]` may give a lighter hover). Faces,
surfaces, text and geometry stay shared. The Tailwind preset needs no change:
`bg-accent`, `text-on-accent` and `hover:bg-accent-hover` read the same
variables. The glow behind `.public-backdrop` is 10 % of the active accent.

The themes there are: `solon` (monochrome: the theme's own ink and paper) and
`djoyride` (starlight gold: `#e8c07a` on the dark page, `#7a5113` on the light
one).

| Brand           | `data-brand`       | Accent                                     | Label               | Hover (light / dark)  |
| --------------- | ------------------ | ------------------------------------------ | ------------------- | --------------------- |
| OrangeCat, Loki | none (the default) | `#ff5c00`                                  | near-black (6.10:1) | `#e44d00` / `#ff7a33` |
| Solon           | `solon`            | the theme's ink / paper (`--text-primary`) | `--text-inverted`   | `#333333` / `#d4d4d4` |

Solon is monochrome, in the register of SpaceX and xAI: its accent is near-black
on the light theme and near-white on the dark one, and the label on it flips the
other way. Ink on the light page is 16.25:1, paper on the dark page 15.71:1, the
label on the accent 16.67:1 / 14.60:1, so the accent is AA for text as well as for
fills and the mark. `test/contrast.test.js` pins each pairing.

**Changing a brand's colour is one edit:** the `[data-brand='<slug>']` block in
`tokens.css` (and, for a chromatic accent, the mark's `iconInk`), a release, and a
version bump in the app. The app sets `data-brand` once and keeps no colour of its
own. To add a brand, add its block after `.dark` and its pairings to that test.

## Marks

Every product's logo, as data, in `@bitbaum/design-tokens/marks`. A mark is
one colour: a `viewBox` and shapes, each stroked or filled with whatever
colour the surface hands it. The products draw their own mark and their
siblings' from here (headers, favicons, share cards, OrangeCat's studio
tiles), so replacing a logo is one change in this package and a release.

```js
import { markFor, markSvg, iconSvg } from '@bitbaum/design-tokens/marks';

const solon = markFor('solon'); // null for a product with no mark yet
markSvg(solon, { size: 32, color: '#141414' }); // standalone <svg> markup
iconSvg(solon); // the app-icon tile (mark in its iconInk on near-black)
```

A mark with no `iconInk` is drawn in the fleet's near-white ink (`ICON_STYLE.ink`),
as Loki's and Solon's are; OrangeCat's has its own.

To replace a mark, or add one for a new product, export the logo as plain
SVG (outlined text, flattened transforms) and run:

```bash
pnpm run marks:import <slug> path/to/logo.svg [--name "Name"] [--motion draw|spin|turn|none] [--icon-ink "#rrggbb"]
```

It keeps the geometry and drops the colours. It refuses transforms, masks,
`<use>`, `<text>` and `<image>`, each with a message saying what to flatten.
It writes `marks/<slug>.mjs` and rebuilds the registry. OrangeCat's and Loki's
marks are drawn by generator functions in their own repositories. Their
output is what is stored here.

## Data maps

`--map-scale-1` … `--map-scale-7` are the one sequential scale for every
choropleth (viridis, dark to light; hex, so an SVG `fill` takes them as is).
Luminance rises at every step, so the scale survives colour-vision deficiency
and greyscale; `test/contrast.test.js` keeps it that way. `--map-no-data` and
`--map-boundary` follow the theme. An area more than one authority claims is
**hatched**, never given a colour of its own: lines of `--map-hatch-width`
every `--map-hatch-gap` at `--map-hatch-angle`, in the text colour. Colour is
never the only carrier: every map has a list and a legend.
