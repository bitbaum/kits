/**
 * Where to find the business.
 *
 * Each place links to OpenStreetMap: no script, no request to anyone until
 * the visitor clicks. The embedded map sits inside a closed <details> with a
 * lazy iframe, so the browser asks OpenStreetMap for tiles only once the
 * visitor opens it — a site does not hand its visitors to a third party on
 * page load. OpenStreetMap, not a map service that tracks.
 */
import type { SiteSection } from '../../schema.js';
import { Blurb, SectionBody, SectionHeading } from './Primitives.js';

const pad = 0.004;

export function osmLink(lat: number, lon: number): string {
  return `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=17/${lat}/${lon}`;
}

export function osmEmbed(lat: number, lon: number): string {
  const bbox = [lon - pad, lat - pad, lon + pad, lat + pad].map((n) => n.toFixed(5)).join('%2C');
  return `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${lat}%2C${lon}`;
}

export function MapSection({
  section,
  index,
}: {
  section: Extract<SiteSection, { kind: 'map' }>;
  index?: number;
}) {
  return (
    <section id={section.anchor} className="scroll-mt-24">
      {section.heading && <SectionHeading index={index}>{section.heading}</SectionHeading>}
      {section.blurb && <div className="sm:pl-10">{<Blurb>{section.blurb}</Blurb>}</div>}
      <SectionBody>
        <ul className="grid gap-6 md:grid-cols-2">
          {section.places.map((place) => (
            <li
              key={`${place.lat},${place.lon}`}
              className="rounded-2xl border border-subtle bg-surface-raised p-6"
            >
              <h3 className="font-heading text-xl font-semibold text-fg-primary">{place.name}</h3>
              {place.address && (
                <address className="mt-2 not-italic text-fg-secondary">{place.address}</address>
              )}
              <a
                href={osmLink(place.lat, place.lon)}
                rel="noopener"
                className="mt-4 inline-flex min-h-11 items-center text-fg-primary underline decoration-accent decoration-2 underline-offset-4"
              >
                {section.openLabel}
              </a>
              <details className="mt-2">
                <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-4 text-fg-primary [&::-webkit-details-marker]:hidden">
                  <span className="underline decoration-strong decoration-2 underline-offset-4">
                    {section.showMapLabel}
                  </span>
                  <span aria-hidden className="text-accent">
                    +
                  </span>
                </summary>
                <iframe
                  title={place.name}
                  src={osmEmbed(place.lat, place.lon)}
                  loading="lazy"
                  referrerPolicy="no-referrer"
                  className="mt-3 block aspect-[4/3] w-full rounded-xl border border-subtle"
                />
              </details>
            </li>
          ))}
        </ul>
      </SectionBody>
    </section>
  );
}
