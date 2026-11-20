/**
 * One page of a site, whole: masthead, the page's own header, its sections,
 * footer.
 *
 * Every consumer wrote this frame by hand around the parts sitekit already
 * owned (camille-boulangerie's catch-all route is the shape copied here,
 * class for class). A server that renders many sites and the repository a
 * site is exported to must render the SAME frame, or "it looks identical when
 * you leave" is a promise kept by care instead of by construction. So the
 * frame is the package's, and both render this component.
 *
 * Framework-free like the rest of the package: the caller resolves the page
 * (`sitePageAt`) and answers its own 404, and passes its router's Link.
 */
import type { ReactNode } from 'react';
import { pageRendersOwnHeader, siteNavItems } from '../model.js';
import type { SitePage, SiteSpec } from '../schema.js';
import { DefaultLink, type LinkLike } from './link.js';
import { SiteFooter, SiteMasthead } from './SiteChrome.js';
import { SiteSections } from './SiteSections.js';
import type { SiteFormsContext } from './sections/FormSection.js';

export interface SiteDocumentProps {
  spec: Pick<SiteSpec, 'chrome' | 'pages'>;
  /** The page to render — `sitePageAt(spec.pages, currentPath)`. */
  page: SitePage;
  /** The path being shown, '' for home; marks the current nav item. */
  currentPath: string;
  Link?: LinkLike;
  /** Rendered above everything else, e.g. a "this is a demo" notice. */
  banner?: ReactNode;
  /** Gives `<main>` this id and puts a skip link to it in the masthead. */
  mainId?: string;
  /** For a static export that serves each page as a directory. */
  trailingSlash?: boolean;
  /** Where forms post and what was just sent; see `FormSection`. */
  forms?: SiteFormsContext;
}

export function SiteDocument({
  spec,
  page,
  currentPath,
  Link = DefaultLink,
  banner,
  mainId,
  trailingSlash,
  forms,
}: SiteDocumentProps) {
  return (
    <>
      {banner}
      <div className="flex min-h-screen flex-col bg-surface-page">
        <SiteMasthead
          chrome={spec.chrome}
          navItems={siteNavItems(spec.pages)}
          currentPath={currentPath}
          Link={Link}
          mainId={mainId}
          trailingSlash={trailingSlash}
        />
        <main id={mainId} className="flex-1">
          <div className="mx-auto max-w-shell px-4 py-14 sm:px-6 sm:py-20 lg:px-8">
            {!pageRendersOwnHeader(page) && (
              <header className="mb-14 border-b border-subtle pb-10">
                <h1 className="font-heading text-3xl font-semibold tracking-display text-fg-primary sm:text-5xl">
                  {page.title}
                </h1>
                {page.intro && (
                  <p className="mt-4 max-w-prose text-lg leading-relaxed text-fg-secondary">
                    {page.intro}
                  </p>
                )}
              </header>
            )}
            <SiteSections sections={page.sections} forms={forms} />
          </div>
        </main>
        <SiteFooter chrome={spec.chrome} />
      </div>
    </>
  );
}
