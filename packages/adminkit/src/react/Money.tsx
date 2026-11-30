import { officeHref } from '../actions.js';
import type { MoneyFigure, MoneyLink, WayToPay } from '../model.js';
import { DefaultLink, classes, wordsFor, type LinkLike, type ScreenProps } from './shared.js';

export type MoneyProps = ScreenProps & {
  /** The path of the back office: `/de/manage`. */
  base: string;
  /** What came in, in the product's words; `null` when the numbers could not be read. */
  figures: readonly MoneyFigure[] | null;
  /** Which ways to pay are on, and what the others still need. */
  ways?: readonly WayToPay[];
  /** The product's own pages for money: each a title, a sentence, and where it leads. */
  links?: readonly MoneyLink[];
  Link?: LinkLike;
};

/** What came in, which ways to pay are on, what is missing. Every row that lacks something leads to where it is fixed. */
export function Money(props: MoneyProps) {
  const { base, figures, ways, links = [], Link = DefaultLink } = props;
  const { lang, w } = wordsFor(props);
  const m = w.money;
  return (
    <section className="adk-screen" lang={lang} data-adk="money">
      {figures === null ? (
        <div className="adk-empty" role="status" data-adk-empty="unreadable">
          <p>{m.unreadable}</p>
          <Link href={officeHref(base, 'money')} className="adk-button">
            {m.again}
          </Link>
        </div>
      ) : figures.length === 0 ? (
        <p className="adk-empty" data-adk-empty="none">
          {m.none}
        </p>
      ) : (
        <dl className="adk-tiles" data-adk-figures>
          {figures.map((f) => (
            <div key={f.label} className="adk-tile">
              <dt className="adk-secondary">{f.label}</dt>
              <dd className="adk-figure">{f.value}</dd>
            </div>
          ))}
        </dl>
      )}
      {ways && (
        <div className="adk-block" data-adk-ways>
          <h2 className="adk-kicker">{m.ways}</h2>
          {ways.length === 0 ? (
            <p className="adk-secondary">{m.noWays}</p>
          ) : (
            <ul className="adk-rows">
              {ways.map((way) => (
                <li key={way.name} className="adk-rowstack" data-adk-way={way.on ? 'on' : 'off'}>
                  <div className="adk-pair">
                    <span className="adk-strong adk-user">{way.name}</span>
                    <span className={classes('adk-pair-value', !way.on && 'adk-secondary')}>
                      {way.on ? m.on : m.off}
                    </span>
                  </div>
                  {!way.on && way.missing && <p className="adk-secondary">{way.missing}</p>}
                  {!way.on && way.act && (
                    <Link href={officeHref(base, way.act.href)} className="adk-button">
                      {way.act.label}
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      {links.length > 0 && (
        <ul className="adk-rows adk-block" data-adk-links>
          {links.map((link) => (
            <li key={link.href}>
              <Link href={officeHref(base, link.href)} className="adk-rowlink">
                <span className="adk-strong">{link.title} →</span>
                {link.body && <span className="adk-secondary">{link.body}</span>}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
