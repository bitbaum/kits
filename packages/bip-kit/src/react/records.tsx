import type { ElementType, JSX, ReactNode } from "react";
import type { ChangelogEntry, ChangelogTag, RoadmapDoc } from "../types.js";
import type { ClaimState } from "../claims.js";
import { statusLabel } from "../feed.js";
import { safeHref } from "./inline.js";

/** Where a roadmap item is on the page: the same `step-<id>` the linked records use. */
export const roadmapItemAnchor = (id: string): string => `step-${id}`;

export interface RoadmapDocumentProps {
  doc: RoadmapDoc;
  /** Heading level when the page already supplies its own title. */
  headingLevel?: 2 | 3 | 4;
  /** Keep the product's existing page header and render only roadmap buckets. */
  showHeader?: boolean;
  /** Optional locale tag applied to the authored document. */
  lang?: string;
  className?: string;
  /** Resolve product-local essay paths through the host router when needed. */
  essayHref?: (href: string) => string;
  essayLink?: (href: string, label: string) => ReactNode;
}

/** Render the typed roadmap contract without imposing product copy or routes. */
export function RoadmapDocument({
  doc,
  headingLevel = 2,
  showHeader = true,
  lang,
  className,
  essayHref = (href) => href,
  essayLink,
}: RoadmapDocumentProps): JSX.Element | null {
  const Heading = `h${headingLevel}` as ElementType;
  const BucketHeading = `h${headingLevel + 1}` as ElementType;
  const ItemHeading = `h${Math.min(6, headingLevel + 2)}` as ElementType;
  return (
    <article className={["bp-roadmap", className].filter(Boolean).join(" ")} lang={lang}>
      {showHeader ? (
        <header className="bp-roadmap-header">
          <p className="bp-record-eyebrow">{doc.eyebrow}</p>
          <Heading>{doc.title}</Heading>
          <p className="bp-record-lede">{doc.lede}</p>
        </header>
      ) : null}
      <div className="bp-roadmap-buckets">
        {doc.buckets.map((bucket, bucketIndex) => {
          const headingId = `bp-roadmap-bucket-${bucketIndex}`;
          return (
            <section
              className="bp-roadmap-bucket"
              key={`${bucket.title}-${bucketIndex}`}
              aria-labelledby={headingId}
            >
              <BucketHeading id={headingId}>{bucket.title}</BucketHeading>
              <p className="bp-roadmap-summary">{bucket.summary}</p>
              <ul className="bp-roadmap-items">
                {bucket.items.map((item, itemIndex) => (
                  <li
                    className="bp-roadmap-item"
                    key={item.id ?? `${item.title}-${itemIndex}`}
                    // The address a "planned" label links to. Without it an
                    // item had an id and nowhere to arrive.
                    id={item.id ? roadmapItemAnchor(item.id) : undefined}
                  >
                    <ItemHeading>{item.title}</ItemHeading>
                    <p>{item.line}</p>
                    {item.details?.length ? (
                      <ul className="bp-roadmap-details">
                        {item.details.map((detail, detailIndex) => (
                          <li key={`${detailIndex}-${detail}`}>{detail}</li>
                        ))}
                      </ul>
                    ) : null}
                    {item.essay && safeHref(essayHref(item.essay.href)) ? (
                      essayLink ? (
                        essayLink(safeHref(essayHref(item.essay.href))!, item.essay.label)
                      ) : (
                        <a className="bp-record-link" href={safeHref(essayHref(item.essay.href))!}>
                          {item.essay.label}
                        </a>
                      )
                    ) : null}
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </article>
  );
}

export interface ChangelogDocumentProps {
  entries: ChangelogEntry[];
  lang?: string;
  className?: string;
  formatDate?: (isoDate: string) => string;
  tagLabels?: Partial<Record<ChangelogTag, string>>;
  /**
   * The word for each `status` key: `{ "works-today": "works today" }`.
   * Default: Shipped, In progress, Planned, Idea; any other key shows as written.
   */
  statusLabels?: Record<string, string>;
}

const defaultTagLabels: Record<ChangelogTag, string> = {
  feature: "Feature",
  improvement: "Improvement",
  fix: "Fix",
  platform: "Platform",
  breaking: "Breaking change",
};

/** Render the typed user-facing changelog contract, preserving machine dates. */
export function ChangelogDocument({
  entries,
  lang,
  className,
  formatDate = (date) => date,
  tagLabels = {},
  statusLabels = {},
}: ChangelogDocumentProps): JSX.Element | null {
  const labels = { ...defaultTagLabels, ...tagLabels };
  return (
    <ol className={["bp-changelog", className].filter(Boolean).join(" ")} lang={lang}>
      {entries.map((entry, index) => {
        const status = statusLabel(entry, statusLabels);
        return (
          <li
            className="bp-changelog-entry"
            key={entry.id ?? `${entry.date}-${entry.title}-${index}`}
          >
            <div className="bp-changelog-meta">
              <time dateTime={entry.date}>{formatDate(entry.date)}</time>
              {status ? (
                <span className="bp-changelog-status" data-status={entry.status}>
                  {status}
                </span>
              ) : null}
              <span className="bp-changelog-tag">{labels[entry.tag]}</span>
            </div>
            <h2>{entry.title}</h2>
            <p>{entry.summary}</p>
            {entry.items?.length ? (
              <ul className="bp-changelog-items">
                {entry.items.map((item, itemIndex) => (
                  <li key={`${itemIndex}-${item}`}>{item}</li>
                ))}
              </ul>
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}

const defaultStatusWords: Record<ClaimState, string> = {
  works: "works today",
  preview: "preview",
  planned: "planned",
  idea: "idea",
};

export type StatusLabelProps = {
  /** The word shown, when it is not the default one (a translation). */
  children?: ReactNode;
  className?: string;
  /**
   * The id of the claim in `claims.json` this label is for. `bip-claims
   * check` then fails when the label wears another state than the claim has.
   */
  claim?: string;
} & (
  | {
      state: "planned" | "idea";
      /** The id of its roadmap item. Required: a plan that is on no roadmap is not a plan. */
      roadmap: string;
      /** Where the roadmap is. Default `/roadmap`. */
      roadmapHref?: string;
    }
  | { state: "works" | "preview"; roadmap?: string; roadmapHref?: string }
);

/**
 * Where a thing stands, as a word. "Planned" and "idea" ARE a link to the
 * roadmap item, by construction: the type will not build without its id, and
 * `bip-claims check` fails when that id is not on the roadmap. On 2026-12-26
 * one product had about a hundred "planned" labels and one link.
 */
export function StatusLabel({
  state,
  roadmap,
  roadmapHref = "/roadmap",
  className,
  children,
  claim,
}: StatusLabelProps): JSX.Element {
  const props = {
    className: ["bp-status", className].filter(Boolean).join(" "),
    "data-status": state,
    "data-roadmap": roadmap,
    "data-claim": claim,
  };
  const word = children ?? defaultStatusWords[state];
  const href = roadmap ? safeHref(`${roadmapHref}#${roadmapItemAnchor(roadmap)}`) : null;
  return href ? (
    <a {...props} href={href}>
      {word}
    </a>
  ) : (
    <span {...props}>{word}</span>
  );
}
