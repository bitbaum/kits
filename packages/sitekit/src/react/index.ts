/**
 * @bitbaum/sitekit/react — the one set of renderers every generated site shares.
 *
 * Emits SEMANTIC utility classes only (`text-fg-primary`, `bg-surface-page`,
 * `font-heading`, …) and ships no colours, faces or radii: each consumer
 * defines those tokens in its own stylesheet. Uniform system, divergent
 * aesthetics — the class contract is in the README.
 */

export { SiteSections } from './SiteSections.js';
export { SiteDocument, type SiteDocumentProps } from './SiteDocument.js';
export { SiteMasthead, SiteFooter } from './SiteChrome.js';
export {
  SiteNav,
  isCurrentNavGroup,
  navMatcher,
  SiteLocales,
  SiteLocaleSwitch,
  SiteLocaleRow,
  SiteAction,
  type SiteLocale,
  type SiteNavGroup,
  type SiteNavLinkGroup,
  type SiteNavFeatured,
  type SiteNavOrderedLink,
  type SiteNavGroupItem,
  type SiteChevronStyle,
} from './SiteNav.js';
export { SiteTabBar, type SiteTabItem } from './SiteTabBar.js';
export { SiteIcon, SITE_ICON_NAMES, type SiteIconName, type SiteIconProps } from './icons.js';
export { NavAutoScroll } from './NavAutoScroll.js';
export { TabBarKeyboard } from './TabBarKeyboard.js';
export { TabBarPress } from './TabBarPress.js';
export { TabBarScroll } from './TabBarScroll.js';
export { DefaultLink, type LinkLike, type LinkProps } from './link.js';
export { SectionHeading, Blurb, SectionBody } from './sections/Primitives.js';
export { HeroSection } from './sections/HeroSection.js';
export { ProseSection, CardsSection, DefinitionsSection } from './sections/ProseSections.js';
export { StatsSection, MeterSection } from './sections/FigureSections.js';
export { IndexSection, TableSection } from './sections/DataSections.js';
export { FeatureSection, ContactSection, FaqSection } from './sections/BusinessSections.js';
export { FormSection, type SiteFormsContext } from './sections/FormSection.js';
export { GallerySection } from './sections/GallerySection.js';
export { MapSection, osmLink, osmEmbed } from './sections/MapSection.js';
export {
  PlanTable,
  WaitlistForm,
  DEFAULT_PLAN_TABLE_LABELS,
  type PlanCard,
  type PlanAction,
  type PlanTableLabels,
  type WaitlistResult,
} from './PlanTable.js';
