import type { ReactNode } from 'react';
import { BarChart, ColumnChart, LineChart } from '@bitbaum/chartkit/react';
import { officeHref } from '../../actions.js';
import { fill, formatDay, type Lang } from '../../words.js';
import { DefaultLink, type LinkLike } from '../../react/shared.js';
import type { Share, UsageReport } from '../usage.js';
import { NUMBERS_WORDS, type NumbersWords } from '../words.js';

export type NumbersProps = {
  /** From `usageReport`; `null` when it could not be read. */
  report: UsageReport | null;
  /** The path of the back office: `/manage`. */
  base: string;
  lang?: Lang;
  /** Any of the words, replaced. */
  words?: Partial<NumbersWords>;
  /**
   * List the newest people. Off when the product's privacy text says the
   * people who run it see how many there are, and not who.
   */
  who?: boolean;
  /** Under the figures: the product's own charts. */
  children?: ReactNode;
  Link?: LinkLike;
};

const SHOWN = 8;

/** Who signs up, who uses the product and what for. Drawn on the server; the charts are chartkit's, each with its table. */
export function Numbers({
  report,
  base,
  lang = 'en',
  words,
  who = true,
  children,
  Link = DefaultLink,
}: NumbersProps) {
  const w = { ...NUMBERS_WORDS[lang], ...words };
  if (!report)
    return (
      <section className="adk-screen" lang={lang} data-adk="numbers">
        <div className="adk-empty" role="status" data-adk-empty="unreadable">
          <p>{w.unreadable}</p>
          <Link href={officeHref(base, 'numbers')} className="adk-button">
            {w.again}
          </Link>
        </div>
      </section>
    );

  const locale = lang === 'de' ? 'de-CH' : 'en-GB';
  const number = (n: number) => n.toLocaleString(locale);
  const day = (iso: string) => formatDay(iso, lang);
  /** Day and month in digits: thirteen of them stand under a chart on a phone. */
  const short = (iso: string) =>
    new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'numeric', timeZone: 'UTC' }).format(
      new Date(iso),
    );
  const tile = (label: string, value: string, note?: string) => (
    <div className="adk-tile" key={label}>
      <dt className="adk-secondary">{label}</dt>
      <dd className="adk-figure">{value}</dd>
      {note && <dd className="adk-secondary">{note}</dd>}
    </div>
  );
  const compared = (label: string, c: { now: number; before: number | null }) =>
    tile(
      label,
      number(c.now),
      c.before === null ? undefined : fill(w.before, { n: number(c.before) }),
    );
  const share = (label: string, s: Share, why: string) =>
    tile(
      label,
      s.of === 0 ? '–' : `${Math.round((s.n / s.of) * 100)} %`,
      s.of === 0 ? w.tooEarly : fill(why, { n: number(s.n), of: number(s.of) }),
    );
  const person = (p: UsageReport['newest'][number]) => (
    <li key={p.id} className="adk-rowstack">
      <p className="adk-strong adk-user">{p.name || p.email || w.unnamed}</p>
      <p className="adk-secondary adk-user">
        {[
          p.name && p.email,
          fill(w.joinedOn, { date: day(p.joined.toISOString()) }),
          p.via,
          p.lastActive ? fill(w.lastActive, { date: day(p.lastActive) }) : w.neverActive,
          p.activeDays > 0 && fill(w.activeDays, { n: number(p.activeDays) }),
        ]
          .filter(Boolean)
          .join(' · ')}
      </p>
    </li>
  );
  const acts = report.active.by === 'acts';
  const used = report.days.some((d) => d.active > 0);

  return (
    <section className="adk-screen" lang={lang} data-adk="numbers">
      <dl className="adk-tiles adk-tiles-numbers" data-adk-figures>
        {tile(w.people, number(report.people))}
        {compared(w.joinedWeek, report.joined.week)}
        {tile(acts ? w.activeToday : w.seenToday, number(report.active.today))}
        {compared(acts ? w.activeWeek : w.seenWeek, report.active.week)}
        {compared(acts ? w.activeMonth : w.seenMonth, report.active.month)}
        {report.started && share(w.started, report.started, w.startedWhy)}
        {share(w.cameBack, report.cameBack, w.cameBackWhy)}
      </dl>
      {report.people === 0 && (
        <p className="adk-empty" data-adk-empty="none">
          {w.nobody}
        </p>
      )}
      {used && (
        <div className="adk-block">
          <LineChart
            title={w.activeChart}
            series={[
              {
                id: 'active',
                label: w.activeChart,
                points: report.days.map((d) => ({ x: d.day, y: d.active })),
              },
            ]}
            yFrom="zero"
            markers="none"
            area
            caption={w.activeCaption}
            locale={locale}
            periodLabel={w.day}
          />
        </div>
      )}
      {report.weeks.some((week) => week.joined > 0) && (
        <div className="adk-block">
          <ColumnChart
            title={w.joinedChart}
            series={[
              {
                id: 'joined',
                label: w.joinedChart,
                points: report.weeks.map((week) => ({ x: short(week.from), y: week.joined })),
              },
            ]}
            caption={w.joinedCaption}
            locale={locale}
            periodLabel={w.week}
          />
        </div>
      )}
      {children}
      {report.did.length > 0 && (
        <div className="adk-block" data-adk-did>
          <h2 className="adk-kicker">{w.did}</h2>
          <ul className="adk-rows">
            {report.did.map((row) => (
              <li key={row.what} className="adk-rowstack">
                <p className="adk-strong">{row.what}</p>
                <p className="adk-secondary">
                  {fill(row.people > 0 ? w.didRow : w.didTimes, {
                    people: number(row.people),
                    n: number(row.times.now),
                  })}{' '}
                  · {fill(w.didBefore, { n: number(row.times.before) })}
                </p>
              </li>
            ))}
          </ul>
        </div>
      )}
      {report.via.length > 0 && (
        <div className="adk-block">
          <BarChart
            title={w.via}
            rows={report.via.map((v) => ({
              label: v.name,
              value: v.people,
              share: v.people / report.people,
            }))}
            caption={w.viaCaption}
            locale={locale}
          />
        </div>
      )}
      {who && report.newest.length > 0 && (
        <div className="adk-block" data-adk-newest>
          <h2 className="adk-kicker">{w.newest}</h2>
          <ul className="adk-rows">{report.newest.slice(0, SHOWN).map(person)}</ul>
          {report.newest.length > SHOWN && (
            <details className="adk-details">
              <summary>{fill(w.more, { n: number(report.newest.length) })}</summary>
              <ul className="adk-rows">{report.newest.slice(SHOWN).map(person)}</ul>
            </details>
          )}
        </div>
      )}
    </section>
  );
}
