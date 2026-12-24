import type { CSSProperties } from 'react';
import {
  BY_ID,
  CATALOG,
  DEFINITION_CHANGES,
  DEFINITIONS_VERSION,
  DEPARTURES,
  DOMAINS,
  type Definition,
} from '../index.js';
import type { CovenantTest } from '../index.js';
import { deltaOf, formatValue } from '../index.js';
import type { Lens } from '../index.js';
import { PACK_ENGLISH, type PackWords } from '../index.js';
import type { Readout } from '../index.js';
import { tiesOk, type Tie } from '../index.js';
import type { BoardWords } from '../index.js';
import { BOARD_ENGLISH } from '../index.js';
import { ENGLISH, MrrMovements, PnlTable, type Words } from './view.js';
import { hasPlan, type PlanReport } from '../index.js';
import { PLAN_ENGLISH, PlanTable, type PlanWords } from './plan-view.js';

export { PACK_ENGLISH, type PackWords };

/**
 * THE PACK: what one reader gets, as one printable document.
 *
 *   1. Who it is for, the date, and which definitions it uses.
 *   2. Whether it ties: every figure stated twice recomputed and compared
 *      (`ties.ts`). A pack that does not tie says so at the top.
 *   3. The reader's headline figures, each with its basis and cases.
 *   4. For a lender: every covenant with the working shown (`covenants.ts`).
 *   5. The statements: P&L and MRR movements.
 *   6. The definitions of every figure in it, where each departs from common
 *      usage, and the dated changes.
 *
 * Built for the complaints in docs/product/executive-portal-research-2026-12-14.md:
 * certificates without calculations, definitions that drift, numbers that
 * do not tie, figures without a stated basis. Server-rendered, prints to a
 * clean A4 (the browser's "save as PDF"), no client code.
 */

const C = {
  ink: 'var(--mk-ink, #191919)',
  ink2: 'var(--mk-ink-2, #666666)',
  line: 'var(--mk-line, rgba(11,11,11,0.10))',
  raised: 'var(--mk-raised, #f7f7f7)',
  good: 'var(--mk-good-ink, #006c10)',
  bad: 'var(--mk-bad-ink, #c62f30)',
  warn: 'var(--mk-warn-ink, #8a5a00)',
  font: "var(--mk-font, system-ui, -apple-system, 'Segoe UI', sans-serif)",
};

const SHEET = `
.mk-pack table{border-collapse:collapse;width:100%}
.mk-pack th,.mk-pack td{text-align:left;padding:8px 10px 8px 0;border-top:1px solid var(--mk-line,rgba(11,11,11,0.10));vertical-align:top}
.mk-pack th{font-weight:500;color:var(--mk-ink-2,#666);font-size:12px}
.mk-pack td.num,.mk-pack th.num{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
.mk-pack section{break-inside:avoid-page;min-width:0;overflow-x:auto}
@media print{.mk-pack{font-size:11px}.mk-pack section{overflow-x:visible}.mk-noprint{display:none!important}.mk-pack h2{break-after:avoid}}
`;

const h2: CSSProperties = { margin: '0 0 6px', fontSize: 17, fontWeight: 600, color: C.ink };
const lead: CSSProperties = { margin: '0 0 12px', fontSize: 13, lineHeight: 1.5, color: C.ink2 };

type Ctx = { currency: string; locale: string; p: PackWords; w: BoardWords };

const labelOf = (d: Definition, w: BoardWords) => w.figures[d.id]?.label ?? d.label;

function Ties({ list, ctx }: { list: readonly Tie[]; ctx: Ctx }) {
  const failed = list.filter((t) => !t.ok);
  const ok = tiesOk(list);
  return (
    <section
      aria-labelledby="mk-ties"
      style={{
        border: `1px solid ${ok ? C.line : C.bad}`,
        borderRadius: 12,
        padding: '14px 16px',
        background: C.raised,
      }}
    >
      <h2 id="mk-ties" style={{ ...h2, fontSize: 15 }}>
        <span aria-hidden="true" style={{ color: ok ? C.good : C.bad }}>
          {ok ? '✓' : '✕'}{' '}
        </span>
        {ctx.p.tiesTitle}
      </h2>
      <p style={{ margin: 0, fontSize: 14, color: ok ? C.ink : C.bad }}>
        {ok ? ctx.p.tiesAll(list.length) : ctx.p.tiesFail(failed.length, list.length)}
      </p>
      {failed.length ? (
        <ul style={{ margin: '8px 0 0', paddingLeft: 18, fontSize: 13, color: C.ink }}>
          {failed.map((t) => (
            <li key={t.id}>
              {t.claim}: {formatValue(t.left, t.unit, ctx.currency, ctx.locale)} ≠{' '}
              {formatValue(t.right, t.unit, ctx.currency, ctx.locale)} ({t.where})
            </li>
          ))}
        </ul>
      ) : null}
      <p style={{ ...lead, margin: '8px 0 0', fontSize: 12 }}>{ctx.p.tiesLead}</p>
    </section>
  );
}

function Headline({ r, ids, ctx }: { r: Readout; ids: readonly string[]; ctx: Ctx }) {
  return (
    <section aria-labelledby="mk-head">
      <h2 id="mk-head" style={h2}>
        {ctx.p.headlineTitle}
      </h2>
      <table>
        <thead>
          <tr>
            <th scope="col">{ctx.p.figure}</th>
            <th scope="col" className="num">
              {ctx.p.value}
            </th>
            <th scope="col" className="num">
              {ctx.p.change}
            </th>
            <th scope="col">{ctx.p.basis}</th>
            <th scope="col" className="num">
              {ctx.p.cases}
            </th>
          </tr>
        </thead>
        <tbody>
          {ids.map((id) => {
            const x = r.readings[id]!;
            const delta = x.metric.value !== null ? deltaOf(x.metric, x.def.better) : null;
            const unit = x.def.unit === 'percent' ? 'count' : x.def.unit;
            return (
              <tr key={id}>
                <th scope="row" style={{ color: C.ink, fontSize: 13 }}>
                  {labelOf(x.def, ctx.w)}
                </th>
                <td
                  className="num"
                  style={{ fontWeight: 600, color: x.metric.value === null ? C.ink2 : C.ink }}
                >
                  {x.status === 'not-connected'
                    ? ctx.p.notConnected
                    : formatValue(x.metric.value, x.def.unit, ctx.currency, ctx.locale)}
                  {x.metric.value !== null &&
                  (x.def.unit === 'months' || x.def.unit === 'days' || x.def.unit === 'hours')
                    ? ` ${ctx.w.units[x.def.unit]}`
                    : ''}
                </td>
                <td className="num" style={{ color: C.ink2 }}>
                  {delta && delta.change !== 0
                    ? `${delta.change > 0 ? '+' : '−'}${formatValue(Math.abs(delta.change), unit, ctx.currency, ctx.locale)}${x.def.unit === 'percent' ? ' pt' : ''}`
                    : '–'}
                </td>
                <td style={{ color: C.ink2 }}>
                  {x.metric.value === null ? (x.metric.why ?? '') : ctx.w.basis[x.metric.basis]}
                </td>
                <td className="num" style={{ color: x.status === 'few' ? C.warn : C.ink2 }}>
                  {x.metric.n ?? '–'}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}

function Covenants({ tests, ctx }: { tests: readonly CovenantTest[]; ctx: Ctx }) {
  if (!tests.length) return null;
  const v = (n: number | null, unit: 'money' | 'months' | 'count') =>
    n === null
      ? '–'
      : `${formatValue(n, unit, ctx.currency, ctx.locale)}${unit === 'months' ? ` ${ctx.w.units.months}` : ''}`;
  return (
    <section aria-labelledby="mk-cov">
      <h2 id="mk-cov" style={h2}>
        {ctx.p.covenantsTitle}
      </h2>
      <p style={lead}>{ctx.p.covenantsLead}</p>
      <table>
        <thead>
          <tr>
            <th scope="col">{ctx.p.lender}</th>
            <th scope="col" className="num">
              {ctx.p.threshold}
            </th>
            <th scope="col" className="num">
              {ctx.p.actual}
            </th>
            <th scope="col" className="num">
              {ctx.p.headroom}
            </th>
            <th scope="col">{ctx.p.inputs}</th>
          </tr>
        </thead>
        <tbody>
          {tests.map((t) => {
            const tone = t.passes === null ? C.warn : t.passes ? C.good : C.bad;
            return (
              <tr key={`${t.loanId}-${t.kind}`}>
                <th scope="row" style={{ color: C.ink, fontSize: 13, fontWeight: 500 }}>
                  {t.lender}
                  <span style={{ display: 'block', color: C.ink2, fontWeight: 400 }}>
                    {ctx.p.test[t.kind]}
                  </span>
                  <span style={{ display: 'block', color: tone, fontWeight: 500 }}>
                    <span aria-hidden="true">
                      {t.passes === null ? '○ ' : t.passes ? '✓ ' : '✕ '}
                    </span>
                    {t.passes === null
                      ? ctx.p.status.unknown
                      : t.passes
                        ? ctx.p.status.pass
                        : ctx.p.status.breach}
                  </span>
                </th>
                <td className="num">{v(t.threshold, t.unit)}</td>
                <td className="num">{v(t.actual, t.unit)}</td>
                <td className="num" style={{ color: tone, fontWeight: 600 }}>
                  {t.headroom === null
                    ? '–'
                    : formatValue(t.headroom * 100, 'percent', ctx.currency, ctx.locale)}
                </td>
                <td style={{ fontSize: 12, color: C.ink2 }}>
                  {t.inputs.map((i) => (
                    <span key={i.label} style={{ display: 'block' }}>
                      {i.label}: {v(i.value, i.unit)} ({i.from})
                    </span>
                  ))}
                  {t.why ? <span style={{ display: 'block', color: C.warn }}>{t.why}</span> : null}
                  <span style={{ display: 'block', marginTop: 4 }}>
                    {ctx.p.definitionUsed}: {t.definition}
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}

/** The definitions of `ids` (or the whole catalog), with departures and dated changes. */
export function Definitions({
  ids,
  w = BOARD_ENGLISH,
  p = PACK_ENGLISH,
  readout,
}: {
  ids?: readonly string[];
  w?: BoardWords;
  p?: PackWords;
  readout?: Readout;
}) {
  const defs = ids ? ids.map((id) => BY_ID.get(id)!).filter(Boolean) : [...CATALOG];
  const domains = [...new Set(defs.map((d) => d.domain))];
  return (
    <section aria-labelledby="mk-defs" style={{ display: 'grid', gap: 14 }}>
      <div>
        <h2 id="mk-defs" style={h2}>
          {p.definitionsTitle}
        </h2>
        <p style={lead}>
          {p.definitionsLead} {p.definitionsOf(DEFINITIONS_VERSION)}.
        </p>
      </div>
      {domains.map((dom) => (
        <div key={dom}>
          <h3 style={{ margin: '0 0 4px', fontSize: 14, fontWeight: 600, color: C.ink }}>
            {w.domains[dom]?.title ?? DOMAINS[dom].title}
          </h3>
          <table>
            <tbody>
              {defs
                .filter((d) => d.domain === dom)
                .map((d) => (
                  <tr key={d.id}>
                    <th
                      scope="row"
                      style={{ width: '28%', color: C.ink, fontSize: 13, fontWeight: 500 }}
                    >
                      {labelOf(d, w)}
                    </th>
                    <td style={{ fontSize: 13, color: C.ink }}>
                      {/* The formula as computed this time when a readout is given (it names the months), else the catalog's. */}
                      {readout?.readings[d.id]?.metric.formula ?? d.formula}
                      {DEPARTURES[d.id] ? (
                        <span style={{ display: 'block', marginTop: 4, color: C.warn }}>
                          <span aria-hidden="true">◐ </span>
                          {p.departs}: {DEPARTURES[d.id]}
                        </span>
                      ) : null}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      ))}
      <div>
        <h3 style={{ margin: '0 0 4px', fontSize: 14, fontWeight: 600, color: C.ink }}>
          {p.changesTitle}
        </h3>
        <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13, color: C.ink2 }}>
          {DEFINITION_CHANGES.map((c) => (
            <li key={c.date + c.change}>
              {c.date}: {c.change}
              {c.ids.length
                ? ` (${c.ids.map((id) => (BY_ID.get(id) ? labelOf(BY_ID.get(id)!, w) : id)).join(', ')})`
                : ''}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

export function Pack({
  readout,
  lens,
  company,
  tieList,
  tests,
  asOfText,
  locale = 'en',
  p = PACK_ENGLISH,
  w = BOARD_ENGLISH,
  words = ENGLISH,
  plan,
  planWords = PLAN_ENGLISH,
}: {
  readout: Readout;
  lens: Lens;
  company: string;
  tieList: readonly Tie[];
  tests: readonly CovenantTest[];
  asOfText: string;
  locale?: string;
  p?: PackWords;
  w?: BoardWords;
  words?: Words;
  /** Plan against actual (`plan.ts`); shown with the statements when there is a plan. */
  plan?: PlanReport;
  planWords?: PlanWords;
}) {
  const ctx: Ctx = { currency: readout.report.currency, locale, p, w };
  const lensTitle = w.lenses[lens.id]?.title ?? lens.title;
  const showCovenants = lens.id === 'lender' || lens.id === 'everything' || lens.id === 'operate';
  // The definitions appendix covers what the pack shows: the headline figures and the covenant figures.
  const defIds = [
    ...new Set([
      ...lens.headline,
      ...(showCovenants && tests.length ? ['cash', 'runway', 'mrr', 'covenantHeadroom'] : []),
    ]),
  ];
  return (
    <article
      className="mk-pack"
      style={{
        display: 'grid',
        gridTemplateColumns: 'minmax(0, 1fr)',
        gap: 26,
        fontFamily: C.font,
        color: C.ink,
        maxWidth: 920,
      }}
    >
      <style>{SHEET}</style>
      <header style={{ display: 'grid', gap: 4 }}>
        <h1 style={{ margin: 0, fontSize: 24, fontWeight: 600 }}>{company}</h1>
        <p style={{ margin: 0, fontSize: 14, color: C.ink2 }}>
          {p.preparedFor(lensTitle)} · {p.asOf(asOfText)} · {p.definitionsOf(DEFINITIONS_VERSION)}
        </p>
      </header>
      <Ties list={tieList} ctx={ctx} />
      <Headline r={readout} ids={lens.headline} ctx={ctx} />
      {showCovenants ? <Covenants tests={tests} ctx={ctx} /> : null}
      <section aria-labelledby="mk-st" style={{ display: 'grid', gap: 14 }}>
        <h2 id="mk-st" style={h2}>
          {p.statementsTitle}
        </h2>
        <PnlTable report={readout.report} locale={locale} words={words} />
        <MrrMovements report={readout.report} locale={locale} words={words} />
        {plan && hasPlan(plan) ? (
          <PlanTable
            plan={plan}
            currency={readout.report.currency}
            locale={locale}
            p={planWords}
            words={words}
          />
        ) : null}
      </section>
      <Definitions ids={defIds} w={w} p={p} readout={readout} />
    </article>
  );
}
