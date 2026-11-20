/**
 * Dispatches a page's sections to their renderers, and numbers them.
 *
 * One renderer for every site is the point: it is what stops fifty customer
 * websites becoming fifty stylesheets, and it is why a site inherits
 * typography, dark mode and reading measure without its owner thinking about
 * any of them. Section shapes are the closed set in the schema.
 *
 * Numbering counts only sections that carry a heading, so an unheaded lead
 * paragraph or a bare table does not consume a number and leave a gap in the
 * sequence a reader can see.
 */

import type { SiteSection } from '../schema.js';
import { HeroSection } from './sections/HeroSection.js';
import { MeterSection, StatsSection } from './sections/FigureSections.js';
import { CardsSection, DefinitionsSection, ProseSection } from './sections/ProseSections.js';
import { IndexSection, TableSection } from './sections/DataSections.js';
import { ContactSection, FaqSection, FeatureSection } from './sections/BusinessSections.js';
import { FormSection, type SiteFormsContext } from './sections/FormSection.js';
import { GallerySection } from './sections/GallerySection.js';
import { MapSection } from './sections/MapSection.js';

/** True when a section shows a heading, and therefore takes the next number. */
function isNumbered(section: SiteSection): boolean {
  return section.kind !== 'hero' && section.kind !== 'table' && Boolean(section.heading);
}

export function SiteSections({
  sections,
  forms,
}: {
  sections: SiteSection[];
  /** Where forms post and what was just sent. Without it a form renders as text. */
  forms?: SiteFormsContext;
}) {
  let counter = 0;

  return (
    <div className="space-y-16">
      {sections.map((section, key) => {
        const index = isNumbered(section) ? ++counter : undefined;

        switch (section.kind) {
          case 'hero':
            return <HeroSection key={key} section={section} />;
          case 'prose':
            return <ProseSection key={key} section={section} index={index} />;
          case 'stats':
            return <StatsSection key={key} section={section} index={index} />;
          case 'meter':
            return <MeterSection key={key} section={section} index={index} />;
          case 'cards':
            return <CardsSection key={key} section={section} index={index} />;
          case 'definitions':
            return <DefinitionsSection key={key} section={section} index={index} />;
          case 'feature':
            return <FeatureSection key={key} section={section} index={index} />;
          case 'contact':
            return <ContactSection key={key} section={section} index={index} />;
          case 'faq':
            return <FaqSection key={key} section={section} index={index} />;
          case 'index':
            return <IndexSection key={key} section={section} index={index} />;
          case 'table':
            return <TableSection key={key} section={section} />;
          case 'map':
            return <MapSection key={key} section={section} index={index} />;
          case 'gallery':
            return <GallerySection key={key} section={section} index={index} />;
          case 'form':
            return <FormSection key={key} section={section} index={index} forms={forms} />;
          default:
            return null;
        }
      })}
    </div>
  );
}
