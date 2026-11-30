import {
  SHOWN,
  officeHref,
  trendWord,
  type Act,
  type PreparedAction,
  type Trend,
} from '../actions.js';
import { fill } from '../words.js';
import { DefaultLink, classes, wordsFor, type LinkLike, type ScreenProps } from './shared.js';

export type OverviewProps = ScreenProps & {
  /** The path of the back office: `/de/manage`. */
  base: string;
  /** From `prepared(providers)`: already in order. */
  actions: readonly PreparedAction[];
  /** The few numbers that say how it is going: four, this week against last. */
  trends?: readonly Trend[];
  /** Show every action, not the first five. */
  all?: boolean;
  /** Where «See all» leads. Default `<base>?all=1`. */
  allHref?: string;
  /** Say «You are in» once, after an invitation was accepted. */
  welcome?: boolean;
  /** The one button when nothing is waiting. Default: a look at Health. */
  emptyAction?: Act;
  Link?: LinkLike;
};

/**
 * What is waiting, already prepared; then the numbers. One primary button:
 * the first action's, because the list is in order of who waits longest.
 */
export function Overview(props: OverviewProps) {
  const { base, actions, trends = [], Link = DefaultLink } = props;
  const { lang, w } = wordsFor(props);
  const o = w.overview;
  const shown = props.all ? actions : actions.slice(0, SHOWN);
  const empty = props.emptyAction ?? { label: o.nothingAct, href: 'health' };
  return (
    <section className="adk-screen" lang={lang} data-adk="overview">
      {props.welcome && (
        <p className="adk-notice" role="status" data-adk-welcome>
          {o.welcome}
        </p>
      )}
      <h2 className="adk-kicker">{o.prepared}</h2>
      {actions.length === 0 ? (
        <div className="adk-empty" data-adk-empty>
          <p>{o.nothing}</p>
          <Link href={officeHref(base, empty.href)} className="adk-button">
            {empty.label}
          </Link>
        </div>
      ) : (
        <ul className="adk-cards" data-adk-actions>
          {shown.map((a, index) => (
            <li
              key={a.id}
              className={classes('adk-card', a.urgency === 'now' && 'adk-card-now')}
              data-adk-area={a.area}
            >
              <p className="adk-card-title adk-user">{a.title}</p>
              {a.detail && <p className="adk-secondary adk-user">{a.detail}</p>}
              {a.draft && (
                <details className="adk-details">
                  <summary>{o.draft}</summary>
                  {a.draft.to && (
                    <p className="adk-secondary adk-user">
                      {fill(o.draftTo, { to: a.draft.to })}
                      {a.draft.subject ? ` · ${a.draft.subject}` : ''}
                    </p>
                  )}
                  <p className="adk-quote adk-user">{a.draft.body}</p>
                </details>
              )}
              <Link
                href={officeHref(base, a.act.href)}
                className={classes('adk-button', index === 0 && 'adk-primary')}
              >
                {a.act.label}
              </Link>
            </li>
          ))}
        </ul>
      )}
      {actions.length > shown.length && (
        <p className="adk-more">
          <Link href={props.allHref ?? `${officeHref(base, '')}?all=1`} className="adk-link">
            {fill(o.more, { n: actions.length })}
          </Link>
        </p>
      )}
      {trends.length > 0 && (
        <div className="adk-block" data-adk-trends>
          <h2 className="adk-kicker">{o.sevenDays}</h2>
          <dl className="adk-tiles">
            {trends.map((t) => {
              const way = trendWord(t);
              return (
                <div key={t.label} className="adk-tile">
                  <dt className="adk-secondary">{t.label}</dt>
                  <dd className="adk-figure">
                    {t.now}
                    {way !== 'same' && (
                      <span aria-hidden="true" className="adk-arrow">
                        {way === 'up' ? '↑' : '↓'}
                      </span>
                    )}
                  </dd>
                  <dd className="adk-muted">{fill(o.before, { n: t.before })}</dd>
                </div>
              );
            })}
          </dl>
        </div>
      )}
    </section>
  );
}
