/**
 * The content model: a site is pages, a page is sections, and sections come
 * from a small CLOSED set of shapes.
 *
 * The closed set is the design, not a limitation. A generator emitting data
 * against this schema is a task with a machine-checkable result; a generator
 * emitting components is not. Per-site quality becomes a property of the
 * renderers — fixing one renderer improves every site ever generated.
 *
 * Zod is the single source of truth here: every TypeScript type is inferred
 * from its schema, never written twice. Extracted from substrata's
 * `config/site-content.ts` (2026-08-26), which remains the reference consumer.
 */

import { z } from 'zod';

import { ALLOWED_HREF_STARTS, isAllowedHref } from './links.js';
import { provenanceSchema } from './provenance.js';

// =====================================================================
// SECTION PARTS
// =====================================================================

/** A stat worth putting at the top of a page. */
export const siteStatSchema = z.object({
  label: z.string().min(1),
  value: z.string().min(1),
  note: z.string().optional(),
});
export type SiteStat = z.infer<typeof siteStatSchema>;

export const siteCardSchema = z.object({
  title: z.string().min(1),
  body: z.string().min(1),
  /** Short trailing line — a price, a status, a jurisdiction. */
  meta: z.string().optional(),
  /** Small decorative glyph above the title, e.g. an emoji. Rendered aria-hidden. */
  icon: z.string().optional(),
  /**
   * One link under the card — "Bestellen", "Mehr erfahren". This is how a
   * shop starts: each product links to where it is actually sold (the
   * owner's OrangeCat listing, or any shop they already use). The site never
   * holds an order or a payment.
   */
  action: z
    .object({
      label: z.string().min(1),
      href: z
        .string()
        // a card has no `path`, so a page of the same site is written as its address
        .refine(
          (href) => href.startsWith('/') || isAllowedHref(href),
          'a link starts with https:, mailto:, tel:, / or #',
        ),
    })
    .optional(),
});
export type SiteCard = z.infer<typeof siteCardSchema>;

export const siteDefinitionSchema = z.object({
  term: z.string().min(1),
  detail: z.string().min(1),
});
export type SiteDefinition = z.infer<typeof siteDefinitionSchema>;

export const siteIndexEntrySchema = z.object({
  label: z.string().min(1),
  /** Small trailing figure — a count, a desk name. Rendered in mono. */
  meta: z.string().optional(),
  /** Fragment this entry jumps to; must match a section's `anchor` on the same page. */
  anchor: z.string().min(1),
});
export type SiteIndexEntry = z.infer<typeof siteIndexEntrySchema>;

/** A call to action: what the button says and where it goes. */
export const siteActionSchema = z.object({
  label: z.string().min(1),
  /** A path, a fragment ('#sortiment'), or a full URL. */
  href: z.string().min(1),
});
export type SiteAction = z.infer<typeof siteActionSchema>;

export const siteImageSchema = z.object({
  src: z.string().min(1),
  /** Required — a generated site does not get to skip accessibility. */
  alt: z.string(),
});
export type SiteImage = z.infer<typeof siteImageSchema>;

/**
 * A physical place. These are exactly the fields the provenance rules exist
 * to protect: a plausible-but-wrong address or opening time is the one detail
 * that actively damages the business a site is about.
 */
export const siteLocationSchema = z.object({
  name: z.string().min(1),
  /** Eyebrow over the name — 'Sonntags geöffnet', 'Nur Take-away'. */
  note: z.string().optional(),
  address: z.string().min(1),
  phone: z.string().optional(),
  hours: z.array(z.string().min(1)).optional(),
});
export type SiteLocation = z.infer<typeof siteLocationSchema>;

export const siteFaqItemSchema = z.object({
  question: z.string().min(1),
  answer: z.string().min(1),
});
export type SiteFaqItem = z.infer<typeof siteFaqItemSchema>;

/** Fragment id shared by every section a reader can jump to. */
const anchor = z.string().min(1).optional();

// =====================================================================
// SECTIONS
// =====================================================================

/**
 * Opens a page in place of the standard title block. An eyebrow, one display
 * statement, and the lead. Only ever the FIRST section of a page — the page
 * schema enforces it, and the shell suppresses its own header when present so
 * the two cannot both render.
 */
export const heroSectionSchema = z.object({
  kind: z.literal('hero'),
  eyebrow: z.string().optional(),
  statement: z.string().min(1),
  lead: z.array(z.string().min(1)),
  /** CTAs. The first renders filled, the rest outlined. A publication has none; a bakery has two. */
  actions: z.array(siteActionSchema).optional(),
});

export const proseSectionSchema = z.object({
  kind: z.literal('prose'),
  heading: z.string().optional(),
  anchor,
  paragraphs: z.array(z.string().min(1)).min(1),
});

export const statsSectionSchema = z.object({
  kind: z.literal('stats'),
  heading: z.string().optional(),
  anchor,
  stats: z.array(siteStatSchema).min(1),
});

/**
 * One number that deserves a picture. The gap between `value` and `of` IS the
 * message — an empty bar is the honest rendering of "nothing sourced yet",
 * and it should look empty.
 */
export const meterSectionSchema = z.object({
  kind: z.literal('meter'),
  heading: z.string().optional(),
  anchor,
  label: z.string().min(1),
  value: z.number().nonnegative(),
  of: z.number().nonnegative(),
  caption: z.string().optional(),
});

export const cardsSectionSchema = z.object({
  kind: z.literal('cards'),
  heading: z.string().optional(),
  blurb: z.string().optional(),
  anchor,
  columns: z.union([z.literal(2), z.literal(3), z.literal(4)]).optional(),
  cards: z.array(siteCardSchema).min(1),
});

export const definitionsSectionSchema = z.object({
  kind: z.literal('definitions'),
  heading: z.string().optional(),
  blurb: z.string().optional(),
  anchor,
  items: z.array(siteDefinitionSchema).min(1),
});

/**
 * A split: a figure (or just space) beside a story. The founder, the
 * workshop, the thing that makes this business this business. The one
 * section on a small-business site that is allowed to be personal.
 */
export const featureSectionSchema = z.object({
  kind: z.literal('feature'),
  heading: z.string().optional(),
  anchor,
  paragraphs: z.array(z.string().min(1)).min(1),
  /** Set in quotation marks by the renderer — do not quote it yourself. */
  quote: z.string().optional(),
  cta: siteActionSchema.optional(),
  image: siteImageSchema.optional(),
});

/** Where the business actually is. See `siteLocationSchema` on why this exists. */
export const contactSectionSchema = z.object({
  kind: z.literal('contact'),
  heading: z.string().optional(),
  blurb: z.string().optional(),
  anchor,
  locations: z.array(siteLocationSchema).min(1),
});

export const faqSectionSchema = z.object({
  kind: z.literal('faq'),
  heading: z.string().optional(),
  anchor,
  items: z.array(siteFaqItemSchema).min(1),
});

/** Jump list for a long page. Without one, fifteen tables is a scroll, not a document. */
export const indexSectionSchema = z.object({
  kind: z.literal('index'),
  heading: z.string().optional(),
  blurb: z.string().optional(),
  entries: z.array(siteIndexEntrySchema).min(1),
});

export const tableSectionSchema = z.object({
  kind: z.literal('table'),
  heading: z.string().optional(),
  blurb: z.string().optional(),
  /** Fragment id, so an `index` entry can link straight here. */
  anchor: z.string().optional(),
  columns: z.array(z.string()).min(1),
  rows: z.array(z.array(z.string())),
  /** Column indices rendered in mono — codes, figures, statuses. */
  monoColumns: z.array(z.number().int().nonnegative()).optional(),
  /** Column index whose cell text is also a status keyword to dot-colour. */
  statusColumn: z.number().int().nonnegative().optional(),
  note: z.string().optional(),
});

/**
 * The fields a form may ask for. Closed, like the section union: each one has
 * a known input type, autocomplete hint and server-side check, so a generated
 * site cannot ask a visitor for something nobody handles (a password, a card
 * number).
 */
/**
 * `date`, `time` and `people` make a form a booking request: the visitor asks
 * for a slot and the owner answers. A real calendar with availability is an
 * app, not a section.
 */
export const SITE_FORM_FIELDS = [
  'name',
  'email',
  'phone',
  'message',
  'date',
  'time',
  'people',
] as const;
export type SiteFormFieldName = (typeof SITE_FORM_FIELDS)[number];

export const siteFormFieldSchema = z.object({
  name: z.enum(SITE_FORM_FIELDS),
  label: z.string().min(1),
  required: z.boolean().optional(),
});
export type SiteFormField = z.infer<typeof siteFormFieldSchema>;

/**
 * A form a visitor sends to the site's owner (a contact form). Posts as plain
 * HTML, so it works without JavaScript; the host decides where it goes. The
 * privacy note is required: what happens to what someone types is part of
 * the form, not small print somewhere else.
 */
export const formSectionSchema = z
  .object({
    kind: z.literal('form'),
    heading: z.string().optional(),
    blurb: z.string().optional(),
    /** Required: the page returns here after sending, and says it was sent. */
    anchor: z.string().min(1),
    fields: z.array(siteFormFieldSchema).min(1),
    submitLabel: z.string().min(1),
    /** Shown after a successful send, e.g. "Danke — wir melden uns." */
    sentText: z.string().min(1),
    /** Who receives it and what they do with it. */
    privacyNote: z.string().min(1),
  })
  .superRefine((form, ctx) => {
    const seen = new Set<string>();
    form.fields.forEach((f, i) => {
      if (seen.has(f.name)) {
        ctx.addIssue({
          code: 'custom',
          path: ['fields', i, 'name'],
          message: `'${f.name}' is asked twice`,
        });
      }
      seen.add(f.name);
    });
    if (!form.fields.some((f) => f.name === 'email' || f.name === 'phone')) {
      ctx.addIssue({
        code: 'custom',
        path: ['fields'],
        message: 'a form needs an email or phone field, or nobody can answer it',
      });
    }
  });

/**
 * Where a place is on a map. Coordinates are given, never looked up: a
 * geocoder's guess at an address is a fabricated fact if it is wrong.
 */
export const siteMapPlaceSchema = z.object({
  name: z.string().min(1),
  address: z.string().optional(),
  lat: z.number().min(-90).max(90),
  lon: z.number().min(-180).max(180),
});
export type SiteMapPlace = z.infer<typeof siteMapPlaceSchema>;

/**
 * Where to find the business: a link to OpenStreetMap for each place (works
 * with no script and no third-party request), and an embedded map that loads
 * only when the visitor opens it.
 */
export const mapSectionSchema = z.object({
  kind: z.literal('map'),
  heading: z.string().optional(),
  blurb: z.string().optional(),
  anchor,
  places: z.array(siteMapPlaceSchema).min(1),
  /** Label of the control that opens the embedded map, e.g. "Karte anzeigen". */
  showMapLabel: z.string().min(1),
  /** Label of each place's link, e.g. "Auf OpenStreetMap öffnen". */
  openLabel: z.string().min(1),
});

/** One picture in a gallery. Width and height are the file's own, in pixels. */
export const siteGalleryImageSchema = z.object({
  src: z.string().min(1),
  /** What the picture shows, for people who cannot see it. Required. */
  alt: z.string().min(1),
  caption: z.string().optional(),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
});
export type SiteGalleryImage = z.infer<typeof siteGalleryImageSchema>;

/**
 * Pictures in a grid: work, rooms, products, a menu. Each keeps its own
 * proportions (width and height reserve the space, so the page does not jump
 * while they load, and nothing is ever stretched or cropped).
 */
export const gallerySectionSchema = z.object({
  kind: z.literal('gallery'),
  heading: z.string().optional(),
  blurb: z.string().optional(),
  anchor,
  columns: z.union([z.literal(2), z.literal(3), z.literal(4)]).optional(),
  images: z.array(siteGalleryImageSchema).min(1),
});

export const siteSectionSchema = z.discriminatedUnion('kind', [
  heroSectionSchema,
  proseSectionSchema,
  statsSectionSchema,
  meterSectionSchema,
  cardsSectionSchema,
  definitionsSectionSchema,
  featureSectionSchema,
  contactSectionSchema,
  faqSectionSchema,
  indexSectionSchema,
  tableSectionSchema,
  formSectionSchema,
  gallerySectionSchema,
  mapSectionSchema,
]);
export type SiteSection = z.infer<typeof siteSectionSchema>;
export type SiteSectionKind = SiteSection['kind'];

// =====================================================================
// PAGES AND CHROME
// =====================================================================

export const sitePageSchema = z
  .object({
    /** '' is the home page; otherwise a single path segment, e.g. 'map'. */
    path: z.string().regex(/^[a-z0-9-]*$/, 'a single lowercase path segment, or "" for home'),
    /** Label in the site's own navigation. Omit to keep a page out of the nav. */
    navLabel: z.string().optional(),
    /** <title> and the page's h1. */
    title: z.string().min(1),
    /** One line under the h1. */
    intro: z.string().optional(),
    sections: z.array(siteSectionSchema).min(1),
  })
  .superRefine((page, ctx) => {
    page.sections.forEach((section, i) => {
      if (section.kind === 'hero' && i > 0) {
        ctx.addIssue({
          code: 'custom',
          path: ['sections', i],
          message: 'a hero opens a page; it can only be the first section',
        });
      }
    });
  });
export type SitePage = z.infer<typeof sitePageSchema>;

/** Everything the site chrome needs: the masthead, the nav, the footer. */
export const siteChromeSchema = z.object({
  name: z.string().min(1),
  tagline: z.string().min(1),
  /** Line in the footer — who runs this and under what rules. */
  footerNote: z.string().min(1),
  /** Canonical host shown in the footer, e.g. 'substrata.orangecat.ch'. */
  host: z.string().optional(),
});
export type SiteChrome = z.infer<typeof siteChromeSchema>;

/**
 * One object a generator emits: the whole site, plus (optionally) where every
 * field of it came from. This is the machine-checkable boundary between "a
 * model wrote something" and "a site we can stand behind".
 */
export const siteSpecSchema = z
  .object({
    chrome: siteChromeSchema,
    pages: z.array(sitePageSchema).min(1),
    provenance: provenanceSchema.optional(),
  })
  .superRefine((spec, ctx) => {
    const seen = new Set<string>();
    spec.pages.forEach((page, i) => {
      if (seen.has(page.path)) {
        ctx.addIssue({
          code: 'custom',
          path: ['pages', i, 'path'],
          message: `duplicate page path '${page.path || '(home)'}'`,
        });
      }
      seen.add(page.path);

      // An index entry that points at nothing is a dead link the reader will
      // actually click — checked per page, where the fragments live. Hero
      // actions get the same check when they point at a fragment.
      const anchors = new Set(
        page.sections.flatMap((s) => ('anchor' in s && s.anchor ? [s.anchor] : [])),
      );
      page.sections.forEach((section, j) => {
        if (section.kind !== 'hero' || !section.actions) return;
        section.actions.forEach((action, k) => {
          if (action.href.startsWith('#') && !anchors.has(action.href.slice(1))) {
            ctx.addIssue({
              code: 'custom',
              path: ['pages', i, 'sections', j, 'actions', k, 'href'],
              message: `action points at '${action.href}', but no section on this page carries that anchor`,
            });
          }
        });
      });
      page.sections.forEach((section, j) => {
        if (section.kind !== 'index') return;
        section.entries.forEach((entry, k) => {
          if (!anchors.has(entry.anchor)) {
            ctx.addIssue({
              code: 'custom',
              path: ['pages', i, 'sections', j, 'entries', k, 'anchor'],
              message: `index entry points at '#${entry.anchor}', but no section on this page carries that anchor`,
            });
          }
        });
      });
    });
  });
export type SiteSpec = z.infer<typeof siteSpecSchema>;

/** Nav entry: a label and where it goes, nothing more. */
export const siteNavItemSchema = z.object({
  path: z.string(),
  label: z.string().min(1),
});
export type SiteNavItem = z.infer<typeof siteNavItemSchema>;

/**
 * A rendered nav link: a {@link SiteNavItem} (an in-site `path`), or a label
 * with an `href` used verbatim ('https://github.com/bitbaum', 'mailto:…',
 * '#top'). Exactly one of the two; `href` must pass `isAllowedHref`.
 */
export const siteNavLinkSchema = z
  .object({
    path: z.string().optional(),
    href: z.string().optional(),
    label: z.string().min(1),
  })
  .superRefine((item, ctx) => {
    if (item.path !== undefined && item.href !== undefined) {
      ctx.addIssue({
        code: 'custom',
        path: ['href'],
        message: 'give exactly one of path or href, not both',
      });
    } else if (item.path === undefined && item.href === undefined) {
      ctx.addIssue({
        code: 'custom',
        path: ['path'],
        message: 'give exactly one of path (an in-site page) or href (a link elsewhere)',
      });
    } else if (item.href !== undefined && !isAllowedHref(item.href)) {
      ctx.addIssue({
        code: 'custom',
        path: ['href'],
        message: `href '${item.href}' must start with ${ALLOWED_HREF_STARTS}; give an in-site page as path`,
      });
    }
  })
  // Once the check has passed exactly one of the two is set; the output says
  // so, keeping only that one, so a parsed item is a SiteNavLink.
  .transform((item): SiteNavLink =>
    item.href !== undefined
      ? { href: item.href, label: item.label }
      : { path: item.path ?? '', label: item.label },
  );
export type SiteNavLink = (
  (SiteNavItem & { href?: never }) | { href: string; label: string; path?: never }
) & {
  /**
   * Passed through to the rendered anchor (0.12), so a product can enhance a
   * link that still works as an href without JavaScript.
   */
  data?: Record<`data-${string}`, string>;
};
