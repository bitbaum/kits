import { fill, type Lang } from '../../words.js';
import { totalsOf, type ProductFigures, type ProductRow, type Total } from '../read.js';
import { PRODUCTS_WORDS, type ProductsWords } from '../words.js';

export type ProductsProps = {
  /** From `readProducts`. */
  rows: readonly ProductRow[];
  lang?: Lang;
  /** Any of the words, replaced. */
  words?: Partial<ProductsWords>;
};

/**
 * Every product on one page: is something wrong, the sums, then a row per
 * product that opens its own back office. What is not known is said, and is
 * in no sum.
 */
export function Products({ rows, lang = 'en', words }: ProductsProps) {
  const w = { ...PRODUCTS_WORDS[lang], ...words };
  if (rows.length === 0)
    return (
      <section className="adk-screen" lang={lang} data-adk="products">
        <p className="adk-empty" data-adk-empty="none">
          {w.none}
        </p>
      </section>
    );

  const locale = lang === 'de' ? 'de-CH' : 'en-GB';
  const number = (n: number) => n.toLocaleString(locale);
  const chf = (n: number) =>
    `CHF ${n.toLocaleString(locale, { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 })}`;
  const totals = totalsOf(rows);
  const tile = (label: string, total: Total, write = number, why?: string) => (
    <div className="adk-tile" key={label}>
      <dt className="adk-secondary">{label}</dt>
      <dd className="adk-figure">{total.known === 0 ? '–' : write(total.sum)}</dd>
      <dd className="adk-secondary">
        {total.known === 0
          ? w.unknown
          : [
              total.known < rows.length &&
                fill(w.from, { n: number(total.known), of: number(rows.length) }),
              why,
            ]
              .filter(Boolean)
              .join('. ')}
      </dd>
    </div>
  );
  const names = (up: boolean | null) =>
    rows
      .filter((row) => row.up === up)
      .map((row) => row.name)
      .join(', ');
  const down = names(false);
  const silent = names(null);
  const known = (label: string, value: number | null, write = number) =>
    value === null ? null : `${label}: ${write(value)}`;
  const figures = (f: ProductFigures) =>
    [
      known(w.accounts, f.accounts),
      known(w.joined, f.joined),
      known(w.active, f.active),
      known(w.paying, f.paying),
      known(w.mrr, f.mrrChf, chf),
    ]
      .filter(Boolean)
      .join(' · ');
  // What needs a look first, then the most used.
  const order = [...rows].sort(
    (a, b) =>
      Number(a.up === true) - Number(b.up === true) ||
      (b.figures.active ?? -1) - (a.figures.active ?? -1) ||
      a.name.localeCompare(b.name),
  );

  return (
    <section className="adk-screen" lang={lang} data-adk="products">
      <p
        className={down || silent ? 'adk-verdict adk-user adk-danger' : 'adk-verdict'}
        role="status"
      >
        {[down && fill(w.down, { names: down }), silent && fill(w.noAnswer, { names: silent })]
          .filter(Boolean)
          .join(' ') || w.allUp}
      </p>
      <dl className="adk-tiles adk-tiles-numbers" data-adk-figures>
        {tile(w.accounts, totals.accounts, number, w.accountsWhy)}
        {tile(w.active, totals.active)}
        {tile(w.joined, totals.joined)}
        {tile(w.paying, totals.paying)}
        {/* Whole francs in the sum: the row below has them to the centime. */}
        {tile(w.mrr, totals.mrrChf, (n) => chf(Math.round(n)))}
      </dl>
      <ul className="adk-rows adk-rows-after">
        {order.map((row) => (
          <li key={row.id} data-adk-product={row.id}>
            <a href={row.href} className="adk-rowlink">
              <span className="adk-pair">
                <span className="adk-strong adk-user">{row.name}</span>
                <span className={row.up ? 'adk-secondary' : 'adk-danger'}>
                  {row.up ? w.up : row.up === false ? w.isDown : w.silent}
                </span>
              </span>
              <span className="adk-secondary">
                {row.state === 'off'
                  ? w.off
                  : row.state === 'unreadable'
                    ? w.unreadable
                    : figures(row.figures) || w.unknown}
              </span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
