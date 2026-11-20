/**
 * @bitbaum/sitekit — a website as data.
 *
 * This root export is framework-free: schemas, inferred types, validation and
 * provenance. The React renderers live behind `@bitbaum/sitekit/react` so a generator
 * or a CI check can depend on the model without pulling in React.
 */

export {
  // schemas (Zod is the SSOT; every type below is inferred from one of these)
  siteSpecSchema,
  sitePageSchema,
  siteChromeSchema,
  siteSectionSchema,
  siteNavItemSchema,
  siteNavLinkSchema,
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
  siteMapPlaceSchema,
  type SiteMapPlace,
  siteGalleryImageSchema,
  type SiteGalleryImage,
  siteFormFieldSchema,
  SITE_FORM_FIELDS,
  type SiteFormField,
  type SiteFormFieldName,
  siteActionSchema,
  siteImageSchema,
  siteLocationSchema,
  siteFaqItemSchema,
  siteStatSchema,
  siteCardSchema,
  siteDefinitionSchema,
  siteIndexEntrySchema,
  // types
  type SiteSpec,
  type SitePage,
  type SiteChrome,
  type SiteSection,
  type SiteSectionKind,
  type SiteNavItem,
  // the one hand-written type: the exactly-one-of union siteNavLinkSchema checks
  type SiteNavLink,
  type SiteStat,
  type SiteCard,
  type SiteDefinition,
  type SiteIndexEntry,
  type SiteAction,
  type SiteImage,
  type SiteLocation,
  type SiteFaqItem,
} from './schema.js';

export {
  provenanceSchema,
  provenanceEntrySchema,
  type Provenance,
  type ProvenanceEntry,
  inferredPaths,
  notFoundPaths,
  assertDeliverable,
} from './provenance.js';

export {
  validateSite,
  siteNavItems,
  pageRendersOwnHeader,
  sitePageAt,
  href,
  navItemHref,
  isCurrentNavItem,
  type HrefOptions,
} from './model.js';

export { isAllowedHref, isExternalHref } from './links.js';

export {
  siteThemeSchema,
  sitePaletteSchema,
  siteThemeCss,
  siteThemeFaces,
  siteSettingsSchema,
  type SiteSettings,
  type SiteSettingsInput,
  contrastRatio,
  relativeLuminance,
  AA_TEXT,
  SITE_FACES,
  SITE_MONO_FACES,
  SITE_RADII,
  type SiteTheme,
  type SiteThemeInput,
  type SitePalette,
  type SiteFace,
  type SiteMonoFace,
  type SiteRadius,
} from './theme.js';
