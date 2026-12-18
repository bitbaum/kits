import type { SpendSafety as Safety, SpendVerdict } from '../spend/safety.js';
import { counted } from '../words.js';
import { classes, wordsFor, type ScreenProps } from './shared.js';

export type SpendSafetyProps = ScreenProps & {
  /** `spendSafety(env, …)` from `@bitbaum/adminkit/spend`. */
  safety: Safety<string, unknown>;
  /** Each path's name and what it is, in the product's words, by id. A path without one shows its id. */
  paths: Readonly<Record<string, { name: string; what?: string }>>;
  /** The daily caps, as the product writes them: `Heidi` · `40 calls · 200,000 tokens in …`. */
  caps?: readonly { label: string; line: string }[];
  /** Under the caps: what a cap means, where it is set. */
  capsNote?: string;
  /**
   * What paying customers fund for AI (`fundedBudget`), amounts already
   * written as money. `null`: could not be read. Leave out for a product that
   * takes no payments.
   */
  funded?: { revenue: string; budget: string; spent: string; payers: number; note?: string } | null;
  /** What costs nothing, one sentence each. */
  free?: readonly string[];
};

const BAD: ReadonlySet<SpendVerdict> = new Set(['capped']);

/**
 * CAN ANYTHING COST THE OWNER MONEY TODAY? The answer first, in one sentence;
 * then every way the product can run up a bill with its verdict and its
 * switches (names, never values); then the caps, what payers fund, and what
 * costs nothing. Renders on the server; reads nothing itself.
 */
export function SpendSafety(props: SpendSafetyProps) {
  const { safety, paths, caps, capsNote, funded, free } = props;
  const { lang, w } = wordsFor(props);
  const s = w.spend;
  return (
    <section className="adk-screen" lang={lang} data-adk="spend">
      <p
        className={classes('adk-verdict', !safety.safe && 'adk-danger')}
        data-adk-verdict={safety.safe ? 'good' : 'bad'}
        role="status"
      >
        {safety.safe ? s.safe : s.open}
      </p>
      <ul className="adk-rows" data-adk-paths>
        {safety.paths.map((path) => {
          const words = paths[path.id];
          return (
            <li
              key={path.id}
              className="adk-rowstack"
              data-adk-path={path.id}
              data-adk-spend={path.verdict}
            >
              <p className="adk-strong">{words?.name ?? path.id}</p>
              <p className={BAD.has(path.verdict) ? 'adk-danger adk-strong' : undefined}>
                {s.verdicts[path.verdict]}
              </p>
              {words?.what && <p className="adk-secondary">{words.what}</p>}
              {path.switches.length > 0 && (
                <p className="adk-muted adk-mono adk-user">
                  {path.switches.map((x, i) => (
                    <span key={x.name}>
                      {i > 0 && ' · '}
                      {x.name}: {x.on ? s.set : s.unset}
                    </span>
                  ))}
                </p>
              )}
            </li>
          );
        })}
      </ul>
      {caps && caps.length > 0 && (
        <div className="adk-block" data-adk-caps>
          <p className="adk-kicker">{s.caps}</p>
          <ul className="adk-rows">
            {caps.map((c) => (
              <li key={c.label} className="adk-rowstack">
                <p className="adk-secondary">{c.label}</p>
                <p>{c.line}</p>
              </li>
            ))}
          </ul>
          {capsNote && <p className="adk-secondary adk-note">{capsNote}</p>}
        </div>
      )}
      {funded !== undefined && (
        <div className="adk-block" data-adk-funded={funded ? 'read' : 'unreadable'}>
          <p className="adk-kicker">{s.funded}</p>
          {funded === null ? (
            <p className="adk-secondary">{s.fundedUnreadable}</p>
          ) : (
            <>
              <dl className="adk-tiles adk-tiles-money">
                {(['revenue', 'budget', 'spent'] as const).map((k) => (
                  <div key={k} className="adk-tile">
                    <dt className="adk-secondary">{s.fundedRows[k]}</dt>
                    <dd className="adk-figure">{funded[k]}</dd>
                  </div>
                ))}
              </dl>
              <p className="adk-secondary adk-note">
                {funded.payers ? counted(s.payers, funded.payers) : s.fundedNone}
              </p>
              {funded.note && <p className="adk-secondary adk-note">{funded.note}</p>}
            </>
          )}
        </div>
      )}
      {free && free.length > 0 && (
        <div className="adk-block" data-adk-free>
          <p className="adk-kicker">{s.free}</p>
          <ul className="adk-rows">
            {free.map((line) => (
              <li key={line} className="adk-secondary">
                {line}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
