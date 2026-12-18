import type { CSSProperties } from 'react';
import { CATALOG, DOMAINS, STREAMS, type Definition, type Domain } from '../index.js';
import { deltaOf, formatValue } from '../index.js';
import { LENSES, type Lens, type LensId } from '../index.js';
import type { Reading, Readout } from '../index.js';
import type { Stream } from '../index.js';
import { CohortGrid, ENGLISH, MrrMovements, PnlTable, type Words } from './view.js';
import { BOARD_ENGLISH, type BoardWords } from '../index.js';
import { benchmarksFor, placeOf, type Benchmark } from '../index.js';

export { BOARD_ENGLISH, type BoardWords };

/**
 * THE BOARD: the whole catalog, read through one lens, disclosed in layers.
 *
 *   1. Who is reading (the lens bar). Six readers, one set of numbers.
 *   2. Their six headline figures, large.
 *   3. The domains they read next, in their order. Each shows its first-tier
 *      figures; the rest fold under "N more". Every row opens to say how it
 *      is computed, on how many cases, and why it matters.
 *   4. What is not measured yet, by what would measure it, the connection
 *      that unlocks the most figures first. Never a zero standing in for
 *      "we don't know".
 *   5. The statements: MRR movements, profit and loss, cohorts.
 *
 * Server-rendered HTML and SVG: the lens is a link, every fold a native
 * `<details>`, so it works without script, prints, and reads aloud. Colours
 * are the kit's `--mk-*` properties; status is always a glyph and a word,
 * never colour alone.
 */

const C = {
  surface: 'var(--mk-surface, #ffffff)',
  raised: 'var(--mk-raised, #f7f7f7)',
  ink: 'var(--mk-ink, #191919)',
  ink2: 'var(--mk-ink-2, #666666)',
  line: 'var(--mk-line, rgba(11,11,11,0.10))',
  quiet: 'var(--mk-quiet, #a3a3a3)',
  accent: 'var(--mk-gain, #257de0)',
  good: 'var(--mk-good-ink, #006c10)',
  bad: 'var(--mk-bad-ink, #c62f30)',
  warn: 'var(--mk-warn-ink, #8a5a00)',
  action: 'var(--mk-action, #111111)',
  onAction: 'var(--mk-on-action, #ffffff)',
  font: "var(--mk-font, system-ui, -apple-system, 'Segoe UI', sans-serif)",
};

/** What inline styles cannot say: markers, focus rings, hover, the open state. Scoped to `.mk-board`. */
const SHEET = `
.mk-board summary::-webkit-details-marker{display:none}
.mk-board summary{list-style:none}
.mk-board summary:focus-visible,.mk-board a:focus-visible{outline:2px solid var(--mk-gain,#257de0);outline-offset:3px;border-radius:10px}
.mk-board details.mk-row>summary:hover .mk-label{text-decoration:underline;text-underline-offset:3px;text-decoration-color:var(--mk-quiet,#a3a3a3)}
.mk-board details.mk-card{transition:border-color .15s ease}
.mk-board details.mk-card:hover,.mk-board details.mk-card[open]{border-color:var(--mk-quiet,#a3a3a3)}
.mk-board a.mk-lens:not([aria-current]):hover{border-color:var(--mk-quiet,#a3a3a3)}
.mk-board details.mk-more[open]>summary .mk-chev{transform:rotate(90deg)}
.mk-board .mk-chev{display:inline-block;transition:transform .15s ease;margin-right:6px;color:var(--mk-quiet,#a3a3a3)}
@media (prefers-reduced-motion:reduce){.mk-board *{transition:none!important}}
@media print{.mk-board details>*{display:block}}
`;

const num: CSSProperties = { fontVariantNumeric: 'tabular-nums', letterSpacing: '-0.01em' };
const small: CSSProperties = { fontSize: 12, lineHeight: 1.45, color: C.ink2 };
const card: CSSProperties = {
  background: C.surface,
  border: `1px solid ${C.line}`,
  borderRadius: 16,
};

function Trend({
  values,
  width = 88,
  height = 28,
}: {
  values: (number | null)[];
  width?: number;
  height?: number;
}) {
  const pts = values.slice(-12);
  const known = pts.filter((v): v is number => v !== null && Number.isFinite(v));
  if (known.length < 2)
    return <span style={{ width, display: 'inline-block' }} aria-hidden="true" />;
  const lo = Math.min(...known);
  const hi = Math.max(...known);
  const x = (i: number) => 3 + (i * (width - 6)) / Math.max(1, pts.length - 1);
  const y = (v: number) => (hi === lo ? height / 2 : 3 + (1 - (v - lo) / (hi - lo)) * (height - 6));
  let d = '';
  pts.forEach((v, i) => {
    if (v === null || !Number.isFinite(v)) return;
    d += `${d && pts[i - 1] !== null ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`;
  });
  const lastIndex =
    pts.length - 1 - [...pts].reverse().findIndex((v) => v !== null && Number.isFinite(v));
  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      aria-hidden="true"
      style={{ display: 'block', flex: 'none' }}
    >
      <path
        d={d}
        fill="none"
        stroke={C.quiet}
        strokeWidth={1.75}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle
        cx={x(lastIndex)}
        cy={y(pts[lastIndex]!)}
        r={3.5}
        fill={C.accent}
        stroke={C.surface}
        strokeWidth={2}
      />
    </svg>
  );
}

type Ctx = { currency: string; locale: string; w: BoardWords; words: Words; lens: LensId };

const labelOf = (def: Definition, w: BoardWords) => w.figures[def.id]?.label ?? def.label;
const aboutOf = (def: Definition, w: BoardWords) => w.figures[def.id]?.about ?? def.about;

function Value({ r, ctx, size }: { r: Reading; ctx: Ctx; size: number }) {
  const v = r.metric.value;
  const unit = r.def.unit;
  const suffix =
    v !== null && (unit === 'months' || unit === 'days' || unit === 'hours')
      ? ctx.w.units[unit]
      : null;
  return (
    <span
      style={{
        ...num,
        fontSize: size,
        fontWeight: 600,
        lineHeight: 1.05,
        color: v === null ? C.quiet : C.ink,
        whiteSpace: 'nowrap',
      }}
    >
      {formatValue(v, unit, ctx.currency, ctx.locale)}
      {suffix ? (
        <span
          style={{
            fontSize: Math.max(12, size * 0.45),
            fontWeight: 500,
            color: C.ink2,
            letterSpacing: 0,
          }}
        >
          {' '}
          {suffix}
        </span>
      ) : null}
    </span>
  );
}

function Change({ r, ctx }: { r: Reading; ctx: Ctx }) {
  if (r.metric.value === null) return null;
  const delta = deltaOf(r.metric, r.def.better);
  if (!delta || delta.change === 0) return null;
  const unit = r.def.unit === 'percent' ? 'count' : r.def.unit;
  const tone = r.def.better === 'none' ? C.ink2 : delta.good ? C.good : C.bad;
  return (
    <span
      style={{ ...num, fontSize: 12, color: tone, whiteSpace: 'nowrap' }}
      title={ctx.w.vsBefore}
    >
      <span aria-hidden="true">{delta.change > 0 ? '↑' : '↓'}</span> {delta.change > 0 ? '+' : '−'}
      {formatValue(Math.abs(delta.change), unit, ctx.currency, ctx.locale)}
      {r.def.unit === 'percent' ? ' pt' : ''}
    </span>
  );
}

function Flag({ r, ctx }: { r: Reading; ctx: Ctx }) {
  if (r.status === 'few')
    return (
      <span style={{ fontSize: 12, color: C.warn, whiteSpace: 'nowrap' }}>
        ◐ {ctx.w.few(r.metric.n ?? 0)}
      </span>
    );
  if (r.status === 'refused')
    return (
      <span style={{ fontSize: 12, color: C.ink2, whiteSpace: 'nowrap' }}>○ {ctx.w.notYet}</span>
    );
  return null;
}

function Method({ r, ctx }: { r: Reading; ctx: Ctx }) {
  return (
    <div style={{ ...small, display: 'grid', gap: 6, paddingTop: 8 }}>
      {r.metric.value === null && r.metric.why ? (
        <p style={{ margin: 0, color: C.ink }}>{r.metric.why}</p>
      ) : null}
      <p style={{ margin: 0 }}>
        <strong style={{ fontWeight: 600, color: C.ink }}>{ctx.w.formula}. </strong>
        {r.metric.formula}{' '}
        <span>
          ({ctx.w.basis[r.metric.basis]}
          {r.metric.n !== undefined ? `, ${ctx.w.basedOn(r.metric.n)}` : ''})
        </span>
      </p>
      <p style={{ margin: 0 }}>
        <strong style={{ fontWeight: 600, color: C.ink }}>{ctx.w.why}. </strong>
        {aboutOf(r.def, ctx.w)}
      </p>
      <Benchmarks r={r} ctx={ctx} />
    </div>
  );
}

const FIT_GLYPH = { same: '●', close: '◐', differs: '○' } as const;

/** One source's benchmark: the figure as they state it, how well it fits, where this figure stands, and the citation. */
function BenchItem({ b, r, ctx }: { b: Benchmark; r: Reading; ctx: Ctx }) {
  const place = r.status === 'measured' ? placeOf(r.metric.value, b) : null;
  const B = ctx.w.bench;
  const s = b.source;
  return (
    <li style={{ borderTop: `1px solid ${C.line}`, padding: '10px 0', display: 'grid', gap: 4 }}>
      <span style={{ color: C.ink, fontSize: 13 }}>{b.says}</span>
      <span>{b.segment}</span>
      {b.quote ? (
        <q lang={b.quoteLang ?? 'en'} style={{ fontStyle: 'italic' }}>
          {b.quote}
        </q>
      ) : null}
      <span style={{ color: b.fit === 'differs' ? C.warn : C.ink2 }}>
        <span aria-hidden="true">{FIT_GLYPH[b.fit]} </span>
        {B.fit[b.fit]}
        {b.fitNote ? `: ${b.fitNote}` : '.'}
      </span>
      {place && (place.meets || place.short) ? (
        <span style={{ color: C.ink }}>
          {place.meets ? B.meets(place.meets.label) : B.below(place.short!.label)}
          {place.meets && place.short ? ` · ${B.short(place.short.label)}` : ''}
        </span>
      ) : null}
      <span>
        {B.source}:{' '}
        <a
          href={s.url}
          rel="noreferrer noopener"
          target="_blank"
          style={{ color: C.ink, textUnderlineOffset: 2 }}
        >
          {s.publisher}
          {s.author ? `, ${s.author}` : ''}
        </a>
        , {s.date}
        {s.sample ? ` · ${B.sample}: ${s.sample}` : ''}
        {s.via ? ` · ${B.via}: ${s.via}` : ''}
      </span>
    </li>
  );
}

function Benchmarks({ r, ctx }: { r: Reading; ctx: Ctx }) {
  const { forReader, others } = benchmarksFor(r.def.id, ctx.lens);
  if (!forReader.length && !others.length) return null;
  const B = ctx.w.bench;
  const list = (bs: Benchmark[]) => (
    <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
      {bs.map((b, i) => (
        <BenchItem key={`${b.source.url}-${i}`} b={b} r={r} ctx={ctx} />
      ))}
    </ul>
  );
  return (
    <details className="mk-more" style={{ marginTop: 2 }}>
      <summary style={{ cursor: 'pointer', color: C.ink, fontWeight: 600, padding: '4px 0' }}>
        <span className="mk-chev" aria-hidden="true">
          ›
        </span>
        {B.title}{' '}
        <span style={{ ...num, fontWeight: 400, color: C.ink2 }}>
          ({forReader.length + others.length})
        </span>
      </summary>
      <p style={{ margin: '4px 0 6px' }}>{B.lead}</p>
      {forReader.length ? list(forReader) : null}
      {others.length ? (
        <details className="mk-more">
          <summary
            style={{
              cursor: 'pointer',
              color: C.ink,
              padding: '8px 0',
              borderTop: `1px solid ${C.line}`,
            }}
          >
            <span className="mk-chev" aria-hidden="true">
              ›
            </span>
            {B.otherReaders(others.length)}
          </summary>
          {list(others)}
        </details>
      ) : null}
    </details>
  );
}

/** A headline figure: label, a large value, its change and trend, and the method one tap away. */
function Headline({ r, ctx }: { r: Reading; ctx: Ctx }) {
  return (
    <details className="mk-card" style={{ ...card, padding: '16px 18px', minWidth: 0 }}>
      <summary style={{ listStyle: 'none', cursor: 'pointer', display: 'grid', gap: 10 }}>
        <span
          style={{
            fontSize: 13,
            color: C.ink2,
            display: 'flex',
            justifyContent: 'space-between',
            gap: 8,
          }}
        >
          <span>{labelOf(r.def, ctx.w)}</span>
          <span aria-hidden="true" style={{ color: C.quiet }}>
            ⓘ
          </span>
        </span>
        <span
          style={{
            display: 'flex',
            alignItems: 'flex-end',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          <Value r={r} ctx={ctx} size={30} />
          {r.metric.series ? <Trend values={r.metric.series.map((p) => p.value)} /> : null}
        </span>
        <span style={{ display: 'flex', gap: 10, minHeight: 17, flexWrap: 'wrap' }}>
          <Change r={r} ctx={ctx} />
          <Flag r={r} ctx={ctx} />
        </span>
      </summary>
      <Method r={r} ctx={ctx} />
    </details>
  );
}

/** One figure in a domain: a row that opens to its method. */
function Row({ r, ctx }: { r: Reading; ctx: Ctx }) {
  return (
    <details className="mk-row" style={{ borderTop: `1px solid ${C.line}` }}>
      <summary
        style={{
          listStyle: 'none',
          cursor: 'pointer',
          display: 'grid',
          gridTemplateColumns: 'minmax(0,1fr) auto',
          alignItems: 'center',
          gap: 12,
          padding: '12px 0',
        }}
      >
        <span style={{ display: 'grid', gap: 2, minWidth: 0 }}>
          <span className="mk-label" style={{ fontSize: 14, color: C.ink }}>
            {labelOf(r.def, ctx.w)}
          </span>
          <span style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <Change r={r} ctx={ctx} />
            <Flag r={r} ctx={ctx} />
          </span>
        </span>
        <span style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          {r.metric.series ? (
            <Trend values={r.metric.series.map((p) => p.value)} width={64} height={22} />
          ) : null}
          <Value r={r} ctx={ctx} size={18} />
        </span>
      </summary>
      <div style={{ paddingBottom: 12 }}>
        <Method r={r} ctx={ctx} />
      </div>
    </details>
  );
}

function Section({ domain, readings, ctx }: { domain: Domain; readings: Reading[]; ctx: Ctx }) {
  const shown = readings.filter((r) => r.status !== 'not-connected');
  if (!shown.length) return null;
  const first = shown.filter((r) => r.def.tier === 1);
  const rest = shown.filter((r) => r.def.tier !== 1);
  const head = first.length ? first : rest.slice(0, 2);
  const tail = first.length ? rest : rest.slice(2);
  const d = ctx.w.domains[domain] ?? DOMAINS[domain];
  return (
    <section style={{ ...card, padding: '18px 20px 8px' }} aria-labelledby={`mk-${domain}`}>
      <h3 id={`mk-${domain}`} style={{ margin: 0, fontSize: 16, fontWeight: 600, color: C.ink }}>
        {d.title}
      </h3>
      <p style={{ ...small, margin: '4px 0 10px' }}>{d.about}</p>
      {head.map((r) => (
        <Row key={r.def.id} r={r} ctx={ctx} />
      ))}
      {tail.length ? (
        <details className="mk-more">
          <summary
            style={{
              cursor: 'pointer',
              fontSize: 13,
              fontWeight: 500,
              color: C.ink,
              padding: '12px 0',
              borderTop: `1px solid ${C.line}`,
            }}
          >
            <span className="mk-chev" aria-hidden="true">
              ›
            </span>
            {ctx.w.more(tail.length)}
          </summary>
          {tail.map((r) => (
            <Row key={r.def.id} r={r} ctx={ctx} />
          ))}
        </details>
      ) : null}
    </section>
  );
}

/** What is not measured, by the connection that would measure it; the one that unlocks most first. */
function Missing({ readings, ctx }: { readings: Reading[]; ctx: Ctx }) {
  const by = new Map<Stream, Reading[]>();
  for (const r of readings.filter((x) => x.status === 'not-connected')) {
    for (const s of r.missing) {
      if (!by.has(s)) by.set(s, []);
      by.get(s)!.push(r);
    }
  }
  if (!by.size) return null;
  const groups = [...by.entries()].sort((a, b) => b[1].length - a[1].length);
  return (
    <details className="mk-card" style={{ ...card, padding: '16px 20px', background: C.raised }}>
      <summary
        style={{
          cursor: 'pointer',
          display: 'flex',
          justifyContent: 'space-between',
          gap: 12,
          alignItems: 'baseline',
        }}
      >
        <span style={{ fontSize: 16, fontWeight: 600, color: C.ink }}>{ctx.w.missingTitle}</span>
        <span style={{ ...small, ...num }}>
          {ctx.w.unlocks(new Set(groups.flatMap(([, rs]) => rs.map((r) => r.def.id))).size)}
        </span>
      </summary>
      <p style={{ ...small, margin: '8px 0 4px' }}>{ctx.w.missingLead}</p>
      <ol style={{ listStyle: 'none', margin: 0, padding: 0 }}>
        {groups.map(([stream, rs]) => {
          const s = ctx.w.streams[stream] ?? STREAMS[stream];
          return (
            <li
              key={stream}
              style={{
                borderTop: `1px solid ${C.line}`,
                padding: '12px 0',
                display: 'grid',
                gap: 6,
              }}
            >
              <span
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  gap: 12,
                  alignItems: 'baseline',
                }}
              >
                <strong style={{ fontSize: 14, fontWeight: 600, color: C.ink }}>{s.title}</strong>
                <span style={{ ...small, ...num, whiteSpace: 'nowrap' }}>
                  {ctx.w.unlocks(rs.length)}
                </span>
              </span>
              <span style={small}>{s.connect}</span>
              <span style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {rs.map((r) => (
                  <span
                    key={r.def.id}
                    style={{
                      fontSize: 12,
                      color: C.ink2,
                      border: `1px solid ${C.line}`,
                      borderRadius: 999,
                      padding: '2px 10px',
                      background: C.surface,
                    }}
                  >
                    {labelOf(r.def, ctx.w)}
                  </span>
                ))}
              </span>
            </li>
          );
        })}
      </ol>
    </details>
  );
}

/** The lens bar: one link per reader, the current one filled. */
function LensBar({
  current,
  hrefFor,
  ctx,
}: {
  current: Lens;
  hrefFor: (id: LensId) => string;
  ctx: Ctx;
}) {
  return (
    <nav aria-label={ctx.w.readers} style={{ display: 'grid', gap: 10 }}>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        {LENSES.map((l) => {
          const on = l.id === current.id;
          return (
            <a
              key={l.id}
              className="mk-lens"
              href={hrefFor(l.id)}
              aria-current={on ? 'page' : undefined}
              style={{
                fontSize: 13,
                fontWeight: 500,
                padding: '7px 14px',
                borderRadius: 999,
                textDecoration: 'none',
                border: `1px solid ${on ? C.action : C.line}`,
                background: on ? C.action : C.surface,
                color: on ? C.onAction : C.ink,
              }}
            >
              {ctx.w.lenses[l.id]?.title ?? l.title}
            </a>
          );
        })}
      </div>
      <p style={{ ...small, margin: 0, fontSize: 13 }}>
        {ctx.w.lenses[current.id]?.reader ?? current.reader}
      </p>
    </nav>
  );
}

export function Board({
  readout,
  lens,
  hrefFor,
  locale = 'en',
  w = BOARD_ENGLISH,
  words = ENGLISH,
  asOfText,
}: {
  readout: Readout;
  lens: Lens;
  hrefFor: (id: LensId) => string;
  locale?: string;
  w?: BoardWords;
  /** The chart and statement words (`view.tsx`). */
  words?: Words;
  /** "14 December 2026", formatted by the app. */
  asOfText?: string;
}) {
  const ctx: Ctx = { currency: readout.report.currency, locale, w, words, lens: lens.id };
  const R = readout.readings;
  const inLens = CATALOG.filter((d) => lens.domains.includes(d.domain)).map((d) => R[d.id]!);
  const showStatements = lens.domains.includes('growth') || lens.domains.includes('efficiency');
  return (
    <div
      className="mk-board"
      style={{ display: 'grid', gap: 28, fontFamily: C.font, color: C.ink }}
    >
      <style>{SHEET}</style>
      <LensBar current={lens} hrefFor={hrefFor} ctx={ctx} />
      <section aria-label={lens.title} style={{ display: 'grid', gap: 12 }}>
        {asOfText ? <p style={{ ...small, margin: 0 }}>{w.asOf(asOfText)}</p> : null}
        <div
          style={{
            display: 'grid',
            gap: 12,
            gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 300px), 1fr))',
            alignItems: 'start',
          }}
        >
          {lens.headline.map((id) => (
            <Headline key={id} r={R[id]!} ctx={ctx} />
          ))}
        </div>
      </section>
      <div
        style={{
          display: 'grid',
          gap: 16,
          gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 380px), 1fr))',
          alignItems: 'start',
        }}
      >
        {lens.domains.map((domain) => (
          <Section
            key={domain}
            domain={domain}
            readings={CATALOG.filter((d) => d.domain === domain).map((d) => R[d.id]!)}
            ctx={ctx}
          />
        ))}
      </div>
      <Missing readings={inLens} ctx={ctx} />
      {showStatements ? (
        <section style={{ display: 'grid', gap: 16 }}>
          <h3 style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>{w.statements}</h3>
          <MrrMovements report={readout.report} locale={locale} words={words} />
          <PnlTable report={readout.report} locale={locale} words={words} />
          <CohortGrid cohorts={readout.report.cohorts} words={words} />
        </section>
      ) : null}
    </div>
  );
}
