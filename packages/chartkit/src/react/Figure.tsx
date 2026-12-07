import type { ReactNode } from "react";

/**
 * One cell of the table behind a chart. A cell with an `href` is a link: a
 * value opens the page it was read from, so the table is proof, not a copy.
 */
export type TableCell = string | number | { text: string; href?: string };

/**
 * The frame every chart shares: a `<figure class="ck-chart">`, the drawing,
 * the caption, and a visually hidden `<table>` of the same values. Nothing a
 * chart says is reachable only by pointing at it. The drawing's decorative
 * parts (the SVG, the ticks, the bars) carry `aria-hidden` themselves; the
 * anchors in it do not, because a keyboard reaches them and a reader must be
 * told what they are.
 */
export function ChartFigure({
  kind,
  caption,
  table,
  children,
  style,
  numbers,
  title,
  subtitle,
}: {
  kind: string;
  caption: string;
  table: { head: string[]; rows: TableCell[][] };
  children: ReactNode;
  style?: Record<string, string | number>;
  /**
   * When set, the table is shown to everyone behind a disclosure with this
   * summary ("Show the numbers"), instead of to screen readers alone.
   */
  numbers?: string;
  /** The finding, above the drawing: "Bavaria has more people than Switzerland". */
  title?: string;
  /** What is measured and in what: "Population, millions, 2024". */
  subtitle?: string;
}) {
  // The table behind the drawing is named by what the chart shows, then where it is from.
  const named = title ? (caption ? `${title}. ${caption}` : title) : caption;
  return (
    <figure className={`ck-chart ck-chart-${kind}`} style={style}>
      {(title || subtitle) && (
        <div className="ck-chart-head">
          {title && <p className="ck-chart-title">{title}</p>}
          {subtitle && <p className="ck-chart-subtitle">{subtitle}</p>}
        </div>
      )}
      <div className="ck-chart-draw">{children}</div>
      {caption && <figcaption className="ck-chart-caption">{caption}</figcaption>}
      {numbers ? (
        <details className="ck-numbers">
          <summary className="ck-numbers-summary">{numbers}</summary>
          <DataTable caption={named} head={table.head} rows={table.rows} visible />
        </details>
      ) : (
        <DataTable caption={named} head={table.head} rows={table.rows} />
      )}
    </figure>
  );
}

/** The values behind a chart, as a table a screen reader walks and a test reads. */
export function DataTable({
  caption,
  head,
  rows,
  visible = false,
}: {
  caption: string;
  head: string[];
  rows: TableCell[][];
  /** Shown on the page (scrolling sideways when wide), not only to a screen reader. */
  visible?: boolean;
}) {
  return (
    <div className={visible ? "ck-numbers-scroll" : "ck-sr"}>
      <table className="ck-chart-table">
        <caption>{caption}</caption>
        <thead>
          <tr>
            {head.map((h) => (
              <th key={h} scope="col">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i}>
              {row.map((cell, j) =>
                j === 0 ? (
                  <th key={j} scope="row">
                    <Cell cell={cell} link={visible} />
                  </th>
                ) : (
                  <td key={j}>
                    <Cell cell={cell} link={visible} />
                  </td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// Only a table on the page carries links: in the hidden one they would be
// keyboard stops nobody can see (the drawing's points already link).
function Cell({ cell, link }: { cell: TableCell; link: boolean }) {
  if (typeof cell !== "object") return <>{cell}</>;
  if (!cell.href || !link) return <>{cell.text}</>;
  return (
    <MaybeLink href={cell.href} className="ck-cell-link">
      {cell.text}
    </MaybeLink>
  );
}

/** A label that is an anchor when it has somewhere to go, else a span. */
export function MaybeLink({
  href,
  className,
  title,
  children,
  style,
}: {
  href?: string;
  className: string;
  title?: string;
  children: ReactNode;
  style?: Record<string, string | number>;
}) {
  if (href) {
    const out = /^https?:\/\//.test(href);
    return (
      <a
        href={href}
        className={className}
        title={title}
        style={style}
        {...(out ? { target: "_blank", rel: "noopener noreferrer" } : {})}
      >
        {children}
      </a>
    );
  }
  return (
    <span className={className} title={title} style={style}>
      {children}
    </span>
  );
}
