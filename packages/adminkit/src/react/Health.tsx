import { officeHref } from '../actions.js';
import type { HealthCheck, HealthSupport } from '../model.js';
import { counted, fill, type Words } from '../words.js';
import {
  DefaultLink,
  classes,
  dayFor,
  wordsFor,
  type DateProps,
  type LinkLike,
  type ScreenProps,
} from './shared.js';

export type HealthProps = ScreenProps &
  DateProps & {
    /** The path of the back office: `/de/manage`. */
    base: string;
    /** What was checked; `null` when the state could not be read. */
    checks: readonly HealthCheck[] | null;
    /** Sentences under the rows, in the product's words: what an allowance means, what to expect. */
    notes?: readonly string[];
    /** What somebody helping will ask for. Folded: one tap down, not on the screen. */
    support?: HealthSupport;
    Link?: LinkLike;
  };

type Row = { id: string; ok: boolean; name: string; status: string; act?: HealthCheck['act'] };

function row(check: HealthCheck, rows: Words['health']['rows']): Row {
  if ('name' in check) return check;
  const words = rows[check.id as keyof typeof rows];
  return {
    id: check.id,
    ok: check.ok,
    name: words?.name ?? check.id,
    status: check.status ?? (check.ok ? words?.good : words?.bad) ?? '',
    act: check.act,
  };
}

/**
 * Whether everything works, said first in one sentence, then row by row in
 * the words of somebody who runs the product. A row that is not working can
 * carry the one thing to press.
 */
export function Health(props: HealthProps) {
  const { base, checks, support, Link = DefaultLink } = props;
  const { lang, w } = wordsFor(props);
  const h = w.health;
  const day = dayFor(props, lang);
  if (!checks || checks.length === 0) {
    return (
      <section className="adk-screen" lang={lang} data-adk="health">
        <div className="adk-empty" data-adk-empty>
          <p>{h.unknown}</p>
          <Link href={officeHref(base, 'health')} className="adk-button">
            {h.again}
          </Link>
        </div>
      </section>
    );
  }
  const rows = checks.map((check) => row(check, h.rows));
  const broken = rows.filter((r) => !r.ok).length;
  return (
    <section className="adk-screen" lang={lang} data-adk="health">
      <p
        className={classes('adk-verdict', broken > 0 && 'adk-danger')}
        data-adk-verdict={broken ? 'bad' : 'good'}
      >
        {broken ? counted(h.bad, broken) : h.good}
      </p>
      <ul className="adk-rows" data-adk-checks>
        {rows.map((r) => (
          <li key={r.id} className="adk-rowstack" data-adk-check={r.ok ? 'good' : 'bad'}>
            <div className="adk-pair">
              <span className="adk-secondary">{r.name}</span>
              <span className={classes('adk-pair-value', !r.ok && 'adk-danger adk-strong')}>
                {r.status}
              </span>
            </div>
            {!r.ok && r.act && (
              <Link href={officeHref(base, r.act.href)} className="adk-button">
                {r.act.label}
              </Link>
            )}
          </li>
        ))}
      </ul>
      {props.notes?.map((note) => (
        <p key={note} className="adk-secondary adk-note">
          {note}
        </p>
      ))}
      {support && (
        <details className="adk-details adk-block" data-adk-support>
          <summary>{h.support}</summary>
          {support.version && (
            <p className="adk-secondary">
              {h.version}: <span className="adk-mono adk-user">{support.version}</span>
            </p>
          )}
          {support.links?.map((link) => (
            <p key={link.href}>
              <Link href={officeHref(base, link.href)} className="adk-link">
                {link.label}
              </Link>
            </p>
          ))}
          <p className="adk-kicker">{h.errors}</p>
          {support.errors.length === 0 ? (
            <p className="adk-secondary">{h.noErrors}</p>
          ) : (
            <ul className="adk-rows" data-adk-errors>
              {support.errors.map((e, index) => (
                <li key={index} className="adk-rowstack">
                  <p className="adk-user">{e.message}</p>
                  <p className="adk-muted adk-user">
                    {e.where ? `${e.where} · ` : ''}
                    {fill(h.errorSeen, { count: e.count, date: day(e.lastSeen) })}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </details>
      )}
    </section>
  );
}
