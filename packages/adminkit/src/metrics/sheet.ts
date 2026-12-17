import { BY_ID, DEFINITIONS_VERSION, DEPARTURES } from './catalog.js';
import { PLAN_FIGURES, type PlanReport } from './plan.js';
import type { Readout } from './readout.js';
import type { Tie } from './ties.js';
import { zipStore } from './zip.js';

/**
 * THE STATEMENTS AS SPREADSHEETS: Excel (.xlsx) and CSV.
 *
 * "Excel is where lenders and accountants work, and an export is the way
 * out" (docs/product/executive-portal-research-2026-12-14.md, item 6). Every
 * figure leaves with its status, basis, cases and formula, so a reader who
 * re-keys nothing can still see what was measured and what was refused.
 *
 * NUMBERS STAY NUMBERS. Money is written in major units (francs, dollars),
 * rounded to the cent, as a number cell, with the currency in the column
 * name; percentages as numbers in percent; a refused or unconnected figure
 * is an empty cell with its status beside it, never a zero.
 *
 * Column names are English, like the feed: a spreadsheet goes to readers in
 * any language. No dependency: the .xlsx is written here (Office Open XML,
 * inline strings, a stored zip, `zip.ts`); a CSV is RFC 4180 with a byte
 * order mark so Excel reads UTF-8, and text that a spreadsheet would run as
 * a formula is defused.
 */

export type Cell = string | number | null;
export type Sheet = { id: string; name: string; head: string[]; rows: Cell[][] };

const major = (minor: number) => Math.round(minor) / 100;
const round = (v: number, digits = 4) => Math.round(v * 10 ** digits) / 10 ** digits;

export function statementSheets(
  r: Readout,
  opts: { plan?: PlanReport; ties?: readonly Tie[] } = {},
): Sheet[] {
  const rep = r.report;
  const cur = rep.currency;
  const sheets: Sheet[] = [];

  sheets.push({
    id: 'figures',
    name: 'Figures',
    head: [
      'Id',
      'Figure',
      'Status',
      'Value',
      'Unit',
      'Basis',
      'Cases',
      'How it is computed',
      'Why missing',
    ],
    rows: Object.values(r.readings).map((g) => {
      const m = g.metric;
      const value =
        m.value === null || g.status === 'not-connected' || g.status === 'refused'
          ? null
          : m.unit === 'money'
            ? major(m.value)
            : round(m.value);
      return [
        m.id,
        g.def.label,
        g.status,
        value,
        m.unit === 'money' ? cur : m.unit,
        m.basis,
        m.n ?? null,
        m.formula,
        m.why ?? (g.missing.length ? `Not connected: ${g.missing.join(', ')}` : null),
      ];
    }),
  });

  const categories = [...new Set(rep.pnl.flatMap((p) => Object.keys(p.byCategory)))].sort();
  sheets.push({
    id: 'pnl',
    name: 'Profit and loss',
    head: [
      'Month',
      `Revenue (${cur})`,
      `Cost of revenue (${cur})`,
      `Gross profit (${cur})`,
      `Operating costs (${cur})`,
      `Net result (${cur})`,
      ...categories.map((c) => `${c} (${cur})`),
    ],
    rows: rep.pnl.map((p) => [
      p.month,
      major(p.revenue),
      major(p.cogs),
      major(p.revenue - p.cogs),
      major(p.opex),
      major(p.revenue - p.cogs - p.opex),
      ...categories.map((c) => major(p.byCategory[c as keyof typeof p.byCategory] ?? 0)),
    ]),
  });

  sheets.push({
    id: 'mrr',
    name: 'MRR movements',
    head: [
      'Month',
      `MRR at start (${cur})`,
      `New (${cur})`,
      `Expansion (${cur})`,
      `Returning (${cur})`,
      `Contraction (${cur})`,
      `Churned (${cur})`,
      `MRR at end (${cur})`,
    ],
    rows: rep.movements.map((m) => [
      m.month,
      major(m.startMrr),
      major(m.newMrr),
      major(m.expansion),
      major(m.reactivation),
      major(m.contraction),
      major(m.churned),
      major(m.endMrr),
    ]),
  });

  const width = Math.max(0, ...rep.cohorts.map((c) => c.active.length));
  sheets.push({
    id: 'cohorts',
    name: 'Cohorts',
    head: ['Started', 'People', ...Array.from({ length: width }, (_, i) => `Active in month ${i}`)],
    rows: rep.cohorts.map((c) => [
      c.month,
      c.size,
      ...Array.from({ length: width }, (_, i) => c.active[i] ?? null),
    ]),
  });

  if (opts.plan) {
    const rows: Cell[][] = [];
    for (const m of opts.plan.months)
      for (const f of PLAN_FIGURES) {
        const c = m.cells[f];
        if (c.plan === null) continue;
        rows.push([
          m.month,
          f,
          m.complete ? 'complete' : 'running',
          major(c.plan),
          c.planFrom,
          c.actual === null ? null : major(c.actual),
          c.variance === null ? null : major(c.variance),
          c.ratio === null ? null : round(c.ratio * 100, 2),
        ]);
      }
    if (rows.length)
      sheets.push({
        id: 'plan',
        name: 'Plan against actual',
        head: [
          'Month',
          'Figure',
          'Month state',
          `Plan (${cur})`,
          'Plan basis',
          `Actual (${cur})`,
          `Variance (${cur})`,
          'Variance (%)',
        ],
        rows,
      });
  }

  if (opts.ties) {
    sheets.push({
      id: 'ties',
      name: 'Ties',
      head: ['Check', 'Left', 'Right', 'Unit', 'Ties', 'Where'],
      rows: opts.ties.map((t) => [
        t.claim,
        t.unit === 'money' ? major(t.left) : round(t.left),
        t.unit === 'money' ? major(t.right) : round(t.right),
        t.unit === 'money' ? cur : t.unit,
        t.ok ? 'yes' : 'NO',
        t.where,
      ]),
    });
  }

  sheets.push({
    id: 'definitions',
    name: 'Definitions',
    head: ['Id', 'Figure', 'How it is computed', 'Departs from common usage', 'Definitions of'],
    rows: Object.keys(r.readings).map((id) => {
      const d = BY_ID.get(id);
      return [
        id,
        d?.label ?? id,
        r.readings[id]!.metric.formula,
        DEPARTURES[id] ?? null,
        DEFINITIONS_VERSION,
      ];
    }),
  });
  return sheets;
}

/** A text cell a spreadsheet would read as a formula or a command starts with an apostrophe (OWASP, CSV injection). */
const defuse = (text: string) => (/^[=+\-@\t\r]/.test(text) ? `'${text}` : text);

/** One sheet as CSV (RFC 4180), with a byte order mark. `;` is what a spreadsheet set to a decimal comma expects. */
export function toCsv(sheet: Sheet, separator: ',' | ';' = ','): string {
  const field = (c: Cell) => {
    if (c === null) return '';
    if (typeof c === 'number') return separator === ';' ? String(c).replace('.', ',') : String(c);
    const t = defuse(c);
    return /["\r\n,;]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
  };
  return `\uFEFF${[sheet.head, ...sheet.rows].map((row) => row.map(field).join(separator)).join('\r\n')}\r\n`;
}

/** Escaped for XML, with the control characters XML 1.0 cannot hold left out (tab, newline and return stay). */
const xml = (t: string) =>
  [...t]
    .filter((ch) => ch.charCodeAt(0) >= 32 || ch === '\t' || ch === '\n' || ch === '\r')
    .join('')
    .replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]!);
const column = (i: number): string =>
  i < 26
    ? String.fromCharCode(65 + i)
    : column(Math.floor(i / 26) - 1) + String.fromCharCode(65 + (i % 26));
/** Excel's rules for a sheet name: 31 characters, none of []:*?/\ , unique. */
const sheetName = (name: string, used: Set<string>) => {
  const base = name.replace(/[[\]:*?/\\]/g, ' ').slice(0, 31) || 'Sheet';
  let out = base;
  for (let i = 2; used.has(out.toLowerCase()); i++) out = `${base.slice(0, 28)} ${i}`;
  used.add(out.toLowerCase());
  return out;
};

function sheetXml(sheet: Sheet): string {
  const rows = [sheet.head, ...sheet.rows].map((row, r) => {
    const cells = row
      .map((c, i) => {
        const ref = `${column(i)}${r + 1}`;
        if (c === null) return '';
        if (typeof c === 'number' && Number.isFinite(c))
          return `<c r="${ref}"${r === 0 ? ' s="1"' : ''}><v>${c}</v></c>`;
        return `<c r="${ref}" t="inlineStr"${r === 0 ? ' s="1"' : ''}><is><t xml:space="preserve">${xml(String(c))}</t></is></c>`;
      })
      .join('');
    return `<row r="${r + 1}">${cells}</row>`;
  });
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetData>${rows.join('')}</sheetData></worksheet>`;
}

/** The sheets as one Excel workbook (.xlsx), bold header row frozen at the top. */
export function toXlsx(sheets: readonly Sheet[]): Uint8Array {
  const used = new Set<string>();
  const names = sheets.map((s) => sheetName(s.name, used));
  const enc = new TextEncoder();
  const files: { name: string; data: Uint8Array }[] = [
    {
      name: '[Content_Types].xml',
      data: enc.encode(
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`,
      ),
    },
    {
      name: '_rels/.rels',
      data: enc.encode(
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
      ),
    },
    {
      name: 'xl/workbook.xml',
      data: enc.encode(
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${names.map((n, i) => `<sheet name="${xml(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`,
      ),
    },
    {
      name: 'xl/_rels/workbook.xml.rels',
      data: enc.encode(
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
      ),
    },
    {
      name: 'xl/styles.xml',
      data: enc.encode(
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs></styleSheet>`,
      ),
    },
    ...sheets.map((s, i) => ({
      name: `xl/worksheets/sheet${i + 1}.xml`,
      data: enc.encode(sheetXml(s)),
    })),
  ];
  return zipStore(files);
}
