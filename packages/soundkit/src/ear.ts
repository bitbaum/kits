/**
 * An ear for what somebody means, however they say it: "wind it up like a jack
 * in the box", "mir ist das viel zu hektisch", "refile la basse à l'autre".
 *
 * A word list knows the sentences somebody thought of. This has learned from
 * examples (`scripts/ear/`) which of about a hundred things a sentence means, and so
 * it also knows sentences nobody wrote down: by their words, by which stand
 * beside each other, and by pieces of them, so that a slip of the finger or
 * another ending does no harm. Each of those marks has a short row of numbers;
 * added up they say what is meant, and how sure that is. No network, no waiting,
 * and all languages at once.
 *
 * The numbers are a file of their own, `@bitbaum/soundkit/ear`: a page can load
 * them when somebody begins to write.
 */
import { folded } from "./letters.js";

/** What was learned, as `scripts/train-ear.mjs` writes it. */
export type EarNumbers = {
  /** The things a sentence can mean, in the order of the numbers. */
  means: readonly string[];
  /** How many rows there are, each for all marks that fall on it, and how long one is. */
  rows: number;
  wide: number;
  /** The rows: only minus, nothing or plus, five of them in a byte, as base64; how much that is in each column. */
  marks: string;
  steps: readonly number[];
  /** What each meaning makes of a sum, eight bits a number, as base64; how large a step is. */
  says: string;
  step: number;
  /** How likely each is before anything was said. */
  first: readonly number[];
};

/** The likeliest first; `sure` is from 0 to 1, and all of them together are 1. */
export type Ear = (text: string) => { means: string; sure: number }[];

/** Nobody says more than this to a music player at once. */
const MOST = 60;

/** A sentence as the ear takes it: small words without accents, 0 for a number, 00 for a time of the day. */
export const spoken = (text: string): string[] =>
  folded(text)
    .replace(/\d{1,2} ?[:h] ?\d\d(?!\d)/g, " 00 ")
    .replace(/\d+(?:[.,]\d+)?/g, " 0 ")
    .replace(/%/g, " percent ")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .split(" ")
    .filter(Boolean)
    .slice(0, MOST);

/** Which row a mark falls on (FNV-1a, mixed once more). */
function rowOf(mark: string, rows: number): number {
  let h = 2166136261;
  for (let i = 0; i < mark.length; i++) h = Math.imul(h ^ mark.charCodeAt(i), 16777619);
  h = Math.imul(h ^ (h >>> 15), 2246822519);
  return ((h ^ (h >>> 13)) >>> 0) % rows;
}

/** The rows of all marks in a sentence: its words, two that stand beside each other, and pieces of three to five letters. */
export function marksOf(words: readonly string[], rows: number): number[] {
  const marks = new Set<string>();
  words.forEach((w, i) => {
    marks.add(` ${w}`);
    marks.add(`${words[i - 1] ?? "^"}_${w}`);
    if (i === words.length - 1) marks.add(`${w}_$`);
    const whole = `<${w}>`;
    for (let long = 3; long <= 5; long++)
      for (let at = 0; at + long <= whole.length; at++) marks.add(whole.slice(at, at + long));
  });
  return [...marks].map((m) => rowOf(m, rows));
}

const bytes = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export function earFrom(n: EarNumbers): Ear {
  const { rows, wide, steps, step, first } = n;
  const signs = new Int8Array(rows * wide);
  bytes(n.marks).forEach((b, i) => {
    for (let k = 0, left = b; k < 5; k++, left = Math.floor(left / 3))
      signs[5 * i + k] = (left % 3) - 1;
  });
  const says = new Int8Array(bytes(n.says).buffer);
  return (text) => {
    const marks = marksOf(spoken(text), rows);
    if (!marks.length) return [];
    const sum = new Float64Array(wide);
    for (const row of marks)
      for (let c = 0; c < wide; c++)
        sum[c] = (sum[c] as number) + (signs[row * wide + c] as number);
    const felt = sum.map((v, c) => Math.tanh((v * (steps[c] as number)) / Math.sqrt(marks.length)));
    const votes = n.means.map((_, k) => {
      let v = first[k] as number;
      for (let c = 0; c < wide; c++)
        v += (says[k * wide + c] as number) * step * (felt[c] as number);
      return v;
    });
    const most = Math.max(...votes);
    const all = votes.map((v) => Math.exp(v - most));
    const total = all.reduce((a, b) => a + b, 0);
    return n.means
      .map((means, k) => ({ means, sure: (all[k] as number) / total }))
      .sort((a, b) => b.sure - a.sure);
  };
}
