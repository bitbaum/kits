/**
 * A site's look as data: the closed set of values the renderers read.
 *
 * Until now every consumer wrote its own `globals.css` to fill the styling
 * contract (README, "The styling contract"). A server that renders many sites
 * from one process cannot run a stylesheet per site, so the contract becomes a
 * value: `siteThemeSchema` holds exactly the tokens the renderers use and
 * nothing else, and `siteThemeCss()` turns one into the custom properties
 * both the section classes (`--color-*`, `--font-*`, `--tracking-*`,
 * `--spacing-shell`) and the chrome (`--sk-*`) read.
 *
 * Two things are refused rather than rendered:
 *  - text below WCAG AA (4.5:1) against either surface it sits on, and a
 *    filled button whose label (the page colour) is below AA on the accent;
 *  - any face not in `SITE_FACES`, so a site never pulls a font from a third
 *    party at its visitors' expense. The host serves the files.
 *
 * Deliberately NOT here: brand values. A theme names a customer's colours;
 * nothing in this file defaults to anyone's brand.
 */
import { z } from 'zod';

// =====================================================================
// FACES
// =====================================================================

/**
 * The faces a theme may name, with the CSS stack each renders as. Every
 * webfont here ships in `@bitbaum/design-tokens/fonts` (faces.json), so a host
 * can self-host it; the `system-*` stacks need no file at all.
 */
export const SITE_FACES = {
  'system-sans': "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
  'system-serif': "Georgia, 'Iowan Old Style', 'Times New Roman', serif",
  helvetica: "'Helvetica Neue', Helvetica, Arial, ui-sans-serif, system-ui, sans-serif",
  inter: "'Inter', system-ui, sans-serif",
  'dm-sans': "'DM Sans', system-ui, sans-serif",
  geist: "'Geist', system-ui, sans-serif",
  montserrat: "'Montserrat', system-ui, sans-serif",
  'space-grotesk': "'Space Grotesk', system-ui, sans-serif",
  fraunces: "'Fraunces', Georgia, serif",
  'cormorant-garamond': "'Cormorant Garamond', Georgia, 'Iowan Old Style', serif",
} as const;
export type SiteFace = keyof typeof SITE_FACES;

export const SITE_MONO_FACES = {
  'system-mono': "ui-monospace, 'SF Mono', Menlo, 'Cascadia Mono', monospace",
  'ibm-plex-mono': "'IBM Plex Mono', ui-monospace, monospace",
  'geist-mono': "'Geist Mono', ui-monospace, monospace",
  'jetbrains-mono': "'JetBrains Mono', ui-monospace, monospace",
} as const;
export type SiteMonoFace = keyof typeof SITE_MONO_FACES;

const faceSchema = z.enum(Object.keys(SITE_FACES) as [SiteFace, ...SiteFace[]]);
const monoFaceSchema = z.enum(Object.keys(SITE_MONO_FACES) as [SiteMonoFace, ...SiteMonoFace[]]);

// =====================================================================
// COLOUR
// =====================================================================

const hex = z
  .string()
  .regex(/^#[0-9a-fA-F]{6}$/, 'a colour is #rrggbb (six hex digits)')
  .transform((s) => s.toLowerCase());

/** WCAG 2.x relative luminance of a #rrggbb colour. */
export function relativeLuminance(color: string): number {
  const channel = (i: number) => {
    const c = parseInt(color.slice(1 + i * 2, 3 + i * 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(0) + 0.7152 * channel(1) + 0.0722 * channel(2);
}

/** WCAG 2.x contrast ratio between two #rrggbb colours, 1 to 21. */
export function contrastRatio(a: string, b: string): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** WCAG AA for body text. Every text token is used at body sizes or smaller. */
export const AA_TEXT = 4.5;

/** The colours the renderers use: one per semantic class in the styling contract. */
export const sitePaletteSchema = z
  .object({
    surfacePage: hex,
    surfaceRaised: hex,
    fgPrimary: hex,
    fgSecondary: hex,
    fgTertiary: hex,
    fgMuted: hex,
    borderSubtle: hex,
    borderStrong: hex,
    accent: hex,
    statusPositive: hex,
    statusWarning: hex,
    statusNegative: hex,
  })
  .superRefine((p, ctx) => {
    // Every fg-* token is rendered as text (fg-muted carries captions and
    // footnotes at text-sm), on the page and on raised cards.
    for (const fg of ['fgPrimary', 'fgSecondary', 'fgTertiary', 'fgMuted'] as const) {
      for (const bg of ['surfacePage', 'surfaceRaised'] as const) {
        const ratio = contrastRatio(p[fg], p[bg]);
        if (ratio < AA_TEXT) {
          ctx.addIssue({
            code: 'custom',
            path: [fg],
            message: `${fg} on ${bg} is ${ratio.toFixed(2)}:1; text needs at least ${AA_TEXT}:1`,
          });
        }
      }
    }
    // The hero's filled button sets its label in the page colour on the accent.
    const button = contrastRatio(p.surfacePage, p.accent);
    if (button < AA_TEXT) {
      ctx.addIssue({
        code: 'custom',
        path: ['accent'],
        message: `a button label (surfacePage) on accent is ${button.toFixed(2)}:1; it needs at least ${AA_TEXT}:1`,
      });
    }
  });
export type SitePalette = z.infer<typeof sitePaletteSchema>;

// =====================================================================
// THEME
// =====================================================================

const tracking = z
  .string()
  .regex(/^-?(0|0?\.\d{1,3})em$/, 'tracking is a small em value, e.g. -0.02em or 0.12em');

export const SITE_RADII = { none: '0', soft: '0.5rem', round: '1rem' } as const;
export type SiteRadius = keyof typeof SITE_RADII;

export const siteThemeSchema = z.object({
  palette: sitePaletteSchema,
  /** Applied under `prefers-color-scheme: dark`. Omit for a light-only site. */
  darkPalette: sitePaletteSchema.optional(),
  type: z.object({
    heading: faceSchema,
    body: faceSchema,
    mono: monoFaceSchema.default('system-mono'),
    /** 400 for a serif display face, 600–700 for a grotesque. */
    headingWeight: z
      .union([z.literal(400), z.literal(500), z.literal(600), z.literal(700)])
      .default(600),
    trackingDisplay: tracking.default('-0.01em'),
    trackingCaps: tracking.default('0.12em'),
  }),
  radius: z.enum(Object.keys(SITE_RADII) as [SiteRadius, ...SiteRadius[]]).default('soft'),
  /** Content width in rem, 48–96. */
  shellRem: z.number().int().min(48).max(96).default(72),
});
export type SiteTheme = z.infer<typeof siteThemeSchema>;
/** What a generator or a person writes: every defaulted field may be left out. */
export type SiteThemeInput = z.input<typeof siteThemeSchema>;

function paletteDeclarations(p: SitePalette): string[] {
  return [
    `--color-surface-page:${p.surfacePage}`,
    `--color-surface-raised:${p.surfaceRaised}`,
    `--color-fg-primary:${p.fgPrimary}`,
    `--color-fg-secondary:${p.fgSecondary}`,
    `--color-fg-tertiary:${p.fgTertiary}`,
    `--color-fg-muted:${p.fgMuted}`,
    `--color-border-subtle:${p.borderSubtle}`,
    `--color-border-strong:${p.borderStrong}`,
    `--color-accent:${p.accent}`,
    `--color-status-positive:${p.statusPositive}`,
    `--color-status-warning:${p.statusWarning}`,
    `--color-status-negative:${p.statusNegative}`,
    // The chrome's own names for the same decisions.
    `--sk-bg:${p.surfacePage}`,
    `--sk-fg:${p.fgPrimary}`,
    `--sk-muted:${p.fgSecondary}`,
    `--sk-raised:${p.surfaceRaised}`,
    `--sk-line:${p.borderSubtle}`,
    `--sk-focus:${p.accent}`,
    `--sk-tab-active:${p.accent}`,
  ];
}

/**
 * The theme as one CSS rule set on `:root` (and a dark override when the theme
 * has one). Parses first, so a value that never passed the schema cannot be
 * emitted — the output contains only hex colours, named stacks and numbers.
 */
export function siteThemeCss(input: SiteThemeInput): string {
  const t = siteThemeSchema.parse(input);
  const scheme = t.darkPalette ? 'light dark' : 'light';
  const root = [
    ...paletteDeclarations(t.palette),
    `--font-heading:${SITE_FACES[t.type.heading]}`,
    `--font-sans:${SITE_FACES[t.type.body]}`,
    `--font-mono:${SITE_MONO_FACES[t.type.mono]}`,
    `--tracking-display:${t.type.trackingDisplay}`,
    `--tracking-caps:${t.type.trackingCaps}`,
    `--spacing-shell:${t.shellRem}rem`,
    `--sk-font:${SITE_FACES[t.type.body]}`,
    `--sk-display:${SITE_FACES[t.type.heading]}`,
    `--sk-display-weight:${t.type.headingWeight}`,
    `--sk-display-tracking:${t.type.trackingDisplay}`,
    `--sk-mono:${SITE_MONO_FACES[t.type.mono]}`,
    `--sk-radius:${SITE_RADII[t.radius]}`,
    `--sk-width:${t.shellRem}rem`,
    `color-scheme:${scheme}`,
  ];
  let css = `:root{${root.join(';')}}`;
  if (t.darkPalette) {
    css += `@media (prefers-color-scheme: dark){:root{${paletteDeclarations(t.darkPalette).join(';')}}}`;
  }
  return css;
}

/**
 * The webfonts a theme needs files for (ids as in design-tokens' faces.json),
 * so a host serves exactly those. System stacks need no file and are left out.
 */
export function siteThemeFaces(input: SiteThemeInput): Array<SiteFace | SiteMonoFace> {
  const t = siteThemeSchema.parse(input);
  const used = [t.type.heading, t.type.body, t.type.mono];
  return [...new Set(used)].filter((f) => !f.startsWith('system-') && f !== 'helvetica');
}

// =====================================================================
// SETTINGS
// =====================================================================

/**
 * What a page needs that is neither content nor design: the document's
 * language, an optional notice above the masthead (a demo of a fictional
 * business says so on every page), and the address its forms go to. Shared by every renderer of a site — the
 * engine and an exported repository — so both read it the same way.
 */
export const siteSettingsSchema = z.object({
  /** BCP 47 tag for `<html lang>`, e.g. 'de-CH', 'fr', 'en'. */
  lang: z
    .string()
    .regex(/^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/, 'a language tag such as de-CH, fr or en')
    .default('de-CH'),
  /** One line shown above the masthead on every page. Plain text. */
  banner: z.string().trim().min(1).max(280).optional(),
  /** Where the site's forms are delivered. Without it a form cannot be sent. */
  formTo: z.email().optional(),
});
export type SiteSettings = z.infer<typeof siteSettingsSchema>;
export type SiteSettingsInput = z.input<typeof siteSettingsSchema>;
