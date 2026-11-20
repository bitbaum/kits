/**
 * Pictures in a grid. Each image keeps its own proportions: the width and
 * height attributes reserve its space before it loads (no layout shift), and
 * it scales down to its column, never up and never cropped. Captions are real
 * figcaptions, so they belong to their picture for a screen reader.
 */
import type { SiteSection } from '../../schema.js';
import { Blurb, SectionBody, SectionHeading } from './Primitives.js';

const COLUMNS = {
  2: 'sm:grid-cols-2',
  3: 'sm:grid-cols-2 lg:grid-cols-3',
  4: 'sm:grid-cols-2 lg:grid-cols-4',
} as const;

export function GallerySection({
  section,
  index,
}: {
  section: Extract<SiteSection, { kind: 'gallery' }>;
  index?: number;
}) {
  return (
    <section id={section.anchor} className="scroll-mt-24">
      {section.heading && <SectionHeading index={index}>{section.heading}</SectionHeading>}
      {section.blurb && <div className="sm:pl-10">{<Blurb>{section.blurb}</Blurb>}</div>}
      <SectionBody>
        <div className={`grid items-start gap-6 ${COLUMNS[section.columns ?? 3]}`}>
          {section.images.map((image) => (
            <figure key={image.src} className="m-0">
              <img
                src={image.src}
                alt={image.alt}
                width={image.width}
                height={image.height}
                loading="lazy"
                decoding="async"
                className="block h-auto w-full max-w-full rounded-xl border border-subtle bg-surface-raised"
              />
              {image.caption && (
                <figcaption className="mt-2 text-sm leading-relaxed text-fg-tertiary">
                  {image.caption}
                </figcaption>
              )}
            </figure>
          ))}
        </div>
      </SectionBody>
    </section>
  );
}
