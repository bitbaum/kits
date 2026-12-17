import type { Domain } from './catalog.js';
import type { LensId } from './lenses.js';
import type { Stream } from './types.js';

/** The board's words (`board.tsx`), apart from it so an app's dictionary can import them without React. */
export type BoardWords = {
  readers: string;
  /** Per lens: title and who it is for. */
  lenses: Partial<Record<LensId, { title: string; reader: string }>>;
  domains: Partial<Record<Domain, { title: string; about: string }>>;
  streams: Partial<Record<Stream, { title: string; connect: string }>>;
  /** Per catalog id: label and why it matters. */
  figures: Record<string, { label?: string; about?: string }>;
  more: (n: number) => string;
  few: (n: number) => string;
  notYet: string;
  formula: string;
  why: string;
  basedOn: (n: number) => string;
  basis: { measured: string; derived: string; assumed: string };
  vsBefore: string;
  units: { months: string; days: string; hours: string };
  missingTitle: string;
  missingLead: string;
  unlocks: (n: number) => string;
  statements: string;
  asOf: (date: string) => string;
  bench: {
    title: string;
    lead: string;
    otherReaders: (n: number) => string;
    fit: { same: string; close: string; differs: string };
    meets: (mark: string) => string;
    short: (mark: string) => string;
    below: (mark: string) => string;
    source: string;
    sample: string;
    via: string;
  };
};

export const BOARD_ENGLISH: BoardWords = {
  readers: 'Who is reading',
  lenses: {},
  domains: {},
  streams: {},
  figures: {},
  more: (n) => `${n} more`,
  few: (n) => `few cases (${n})`,
  notYet: 'not yet',
  formula: 'How it is computed',
  why: 'Why it matters',
  basedOn: (n) => `on ${n} cases`,
  basis: { measured: 'counted', derived: 'computed', assumed: 'entered' },
  vsBefore: 'vs. the month before',
  units: { months: 'months', days: 'days', hours: 'hours' },
  missingTitle: 'Not measured yet',
  missingLead:
    'Figures this business does not have the data for. Each connection below unlocks them; the first unlocks the most.',
  unlocks: (n) => (n === 1 ? '1 figure' : `${n} figures`),
  statements: 'Statements',
  asOf: (date) => `As of ${date}`,
  bench: {
    title: 'What published sources call good',
    lead: 'Each as its source states it. Where a source measures differently, it is context only, and this figure is not placed against it.',
    otherReaders: (n) => (n === 1 ? '1 more, for other readers' : `${n} more, for other readers`),
    fit: { same: 'Same measure', close: 'Close', differs: 'Measured differently, context only' },
    meets: (mark) => `This figure meets ${mark}`,
    short: (mark) => `Next: ${mark}`,
    below: (mark) => `This figure does not meet ${mark}`,
    source: 'Source',
    sample: 'Sample',
    via: 'Read in',
  },
};
