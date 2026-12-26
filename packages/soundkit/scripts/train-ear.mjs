// Teaches the ear (src/ear.ts) what people mean, from the sentences in scripts/ear/.
//
//   pnpm run build && node scripts/train-ear.mjs          about two minutes; writes src/ear-numbers.ts
//   node scripts/train-ear.mjs --measure                  only how good the numbers there are
//
// en.txt, de.txt …: "## " and a plain sentence the package understands, below it
// other ways to say the same. "a wish" is about music to find, "talk" about no
// music at all. To teach it something, write more ways to say it there: different
// words help, the same ones again do not. unseen-en.txt … are never learned from.
// They say how well it does with people it has not met; do not tune with them.
//
// The method is an old one. Every mark of a sentence (`marksOf`) has a row of
// numbers; their sum, bent, times a second table gives a vote for each meaning.
// Both tables are learned step by step from sentences whose meaning is known
// (stochastic gradient descent, AdaGrad), with some marks left out at random and
// a few slips of the finger, so that it does not lean on a single word. In the end
// a number of the first table is only minus, nothing or plus, so that a page has a
// hundred kilobytes to load and not a megabyte; most rounds are learned with those,
// and nothing is lost by it. The same sentences and the same seed give the same
// numbers.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { earFrom, marksOf, spoken } from "../dist/ear.js";

const here = dirname(fileURLToPath(import.meta.url));
const LANGS = ["en", "de", "fr", "es", "pt"];
const option = (name, otherwise) => {
  const at = process.argv.indexOf(`--${name}`);
  return at < 0 ? otherwise : (process.argv[at + 1] ?? "");
};
const number = (name, otherwise) => Number(option(name, otherwise));
const from = option("from", join(here, "ear"));
const to = option("to", join(here, "../src/ear-numbers.ts"));

const ROWS = number("rows", 8192);
const WIDE = number("wide", 64);
const ROUNDS = number("rounds", 24);
const SPEED = number("speed", 0.15);
const LEFT_OUT = number("left-out", 0.4);
const SLIPS = number("slips", 0.3);
/** What is known for certain is still learned with a little doubt: the numbers stay small, and "sure" honest. */
const DOUBT = number("doubt", 0.05);
const SMALL = number("small", 1e-5);
/** How often two things are said in one breath: "loop this and take the bass out" is half the one and half the other. */
const TWO = number("two", 0.15);
/** From which part of the rounds on the numbers are as coarse as they will be, and how much plus and minus are: so many times the usual size in their column. */
const COARSE = number("coarse", 0.3);
const REACH = number("reach", 1.3);

let seed = number("seed", 7);
/** Mulberry32: the same row of chances every time. */
function chance() {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** These are not orders, and never the half of a sentence. */
const NONE = new Set(["a wish", "talk"]);
const ALONE = new Set([...NONE, "write a new song", "in another style"]);

/** [meaning, sentence, language] of one kind of files. */
export const sentences = (kind = "") =>
  LANGS.flatMap((lang) => {
    let means = "";
    const out = [];
    for (const line of readFileSync(join(from, `${kind}${lang}.txt`), "utf8").split("\n"))
      if (line.startsWith("## ")) means = line.slice(3).trim();
      else if (line.trim()) out.push([means, line.trim(), lang]);
    return out;
  });

/** Two letters changed places, one is missing, twice there, or another one. */
const slipped = (words) =>
  words.map((w) => {
    if (w.length < 4 || chance() > 0.12) return w;
    const i = 1 + Math.floor(chance() * (w.length - 2));
    const which = chance();
    if (which < 0.35) return w.slice(0, i) + w.slice(i + 1);
    if (which < 0.7) return w.slice(0, i) + w[i + 1] + w[i] + w.slice(i + 2);
    if (which < 0.85) return w.slice(0, i) + w[i] + w.slice(i);
    return w.slice(0, i) + String.fromCharCode(97 + Math.floor(chance() * 26)) + w.slice(i + 1);
  });

/** How much plus and minus are in each column. */
const stepsOf = (rows) =>
  Array.from({ length: WIDE }, (_, c) => {
    let square = 0;
    for (let r = 0; r < ROWS; r++) square += rows[r * WIDE + c] ** 2;
    return short(REACH * Math.sqrt(square / ROWS));
  });
const sign = (v, step) => Math.max(-1, Math.min(1, Math.round(v / step)));
const short = (v) => Number(v.toPrecision(4));

function learned() {
  const all = sentences();
  const means = [...new Set(all.map(([m]) => m))];
  const K = means.length;
  const examples = all
    .map(([m, s, lang]) => ({ k: means.indexOf(m), words: spoken(s), lang }))
    .filter((x) => x.words.length)
    .map((x) => ({ ...x, marks: marksOf(x.words, ROWS) }));
  /** What can be said together with something else, by language. */
  const orders = Object.fromEntries(
    LANGS.map((l) => [l, examples.filter((x) => x.lang === l && !ALONE.has(means[x.k]))]),
  );
  const count = new Float64Array(K);
  for (const x of examples) count[x.k]++;
  // the rarer ones count for more, up to twice as much
  const usual = examples.length / K;
  const weight = count.map((n) => Math.min(2, Math.max(0.5, Math.sqrt(usual / n))));

  const rows = Float32Array.from({ length: ROWS * WIDE }, () => (chance() - 0.5) * 0.2);
  const says = Float32Array.from({ length: K * WIDE }, () => (chance() - 0.5) * 0.5);
  const first = new Float32Array(K);
  const past = [rows, says, first].map((x) => new Float32Array(x.length).fill(1e-3));
  const sum = new Float32Array(WIDE);
  const felt = new Float32Array(WIDE);
  const back = new Float32Array(WIDE);
  const vote = new Float32Array(K);
  const turn = (table, before, i, by, speed) => {
    before[i] += by * by;
    table[i] -= (speed * by) / Math.sqrt(before[i]);
  };
  for (let round = 0; round < ROUNDS; round++) {
    const speed = SPEED * (1 - 0.9 * (round / ROUNDS));
    const steps = round >= COARSE * ROUNDS ? stepsOf(rows) : null;
    for (let i = examples.length - 1; i > 0; i--) {
      const j = Math.floor(chance() * (i + 1));
      [examples[i], examples[j]] = [examples[j], examples[i]];
    }
    for (const x of examples) {
      const list = orders[x.lang];
      const and =
        chance() < TWO && !ALONE.has(means[x.k]) ? list[Math.floor(chance() * list.length)] : null;
      const also = and && and.k !== x.k ? and.k : -1;
      const words = also < 0 ? x.words : [...x.words, ...and.words];
      const slips = chance() < SLIPS;
      const whole = slips || also >= 0 ? marksOf(slips ? slipped(words) : words, ROWS) : x.marks;
      const marks = whole.filter(() => chance() >= LEFT_OUT);
      if (!marks.length) continue;
      const share = 1 / Math.sqrt(marks.length);
      sum.fill(0);
      for (const r of marks)
        for (let c = 0; c < WIDE; c++) {
          const v = rows[r * WIDE + c];
          sum[c] += steps ? sign(v, steps[c]) * steps[c] : v;
        }
      for (let c = 0; c < WIDE; c++) felt[c] = Math.tanh(sum[c] * share);
      let most = -Infinity;
      for (let k = 0; k < K; k++) {
        let v = first[k];
        for (let c = 0; c < WIDE; c++) v += says[k * WIDE + c] * felt[c];
        vote[k] = v;
        if (v > most) most = v;
      }
      let total = 0;
      for (let k = 0; k < K; k++) total += vote[k] = Math.exp(vote[k] - most);
      back.fill(0);
      for (let k = 0; k < K; k++) {
        const wanted = k === x.k || k === also ? (1 - DOUBT) / (also < 0 ? 1 : 2) : DOUBT / (K - 1);
        const off = (vote[k] / total - wanted) * weight[x.k];
        if (Math.abs(off) < 1e-5) continue;
        turn(first, past[2], k, off, speed);
        for (let c = 0; c < WIDE; c++) {
          const i = k * WIDE + c;
          back[c] += off * says[i];
          turn(says, past[1], i, off * felt[c] + SMALL * says[i], speed);
        }
      }
      for (let c = 0; c < WIDE; c++) back[c] *= share * (1 - felt[c] * felt[c]);
      for (const r of marks)
        for (let c = 0; c < WIDE; c++) {
          const i = r * WIDE + c;
          turn(rows, past[0], i, back[c] + SMALL * rows[i], speed);
        }
    }
  }
  return { means, rows, says, first };
}

const base64 = (b) => Buffer.from(b.buffer, b.byteOffset, b.byteLength).toString("base64");

/** The same as it is kept: five numbers of the first table in a byte, one of the second. */
function packed({ means, rows, says, first }) {
  const steps = stepsOf(rows);
  const marks = new Uint8Array(Math.ceil((ROWS * WIDE) / 5));
  rows.forEach((v, i) => {
    marks[Math.floor(i / 5)] += (sign(v, steps[i % WIDE]) + 1) * 3 ** (i % 5);
  });
  const step = short(says.reduce((a, b) => Math.max(a, Math.abs(b)), 0) / 127);
  const said = Int8Array.from(says, (v) => Math.max(-127, Math.min(127, Math.round(v / step))));
  return {
    means,
    rows: ROWS,
    wide: WIDE,
    marks: base64(marks),
    steps,
    says: base64(said),
    step,
    first: Array.from(first, short),
  };
}

/** Of the sentences it never saw: how many it gets right, and how many wrong, where it is at least so sure. */
export function measured(ear, unseen = sentences("unseen-")) {
  const got = unseen.map(([m, s, lang]) => ({
    m,
    s,
    lang,
    ...(ear(s)[0] ?? { means: "", sure: 0 }),
  }));
  const orders = got.filter((g) => !NONE.has(g.m));
  const wishes = got.filter((g) => NONE.has(g.m));
  const part = (list, is) => ((100 * list.filter(is).length) / list.length).toFixed(1);
  for (const sure of [0, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9]) {
    const told = (g) => g.sure >= sure && !NONE.has(g.means);
    const right = (g) => told(g) && g.means === g.m;
    const wrong = (g) => told(g) && g.means !== g.m;
    const each = LANGS.map(
      (l) =>
        `${l} ${part(
          orders.filter((g) => g.lang === l),
          right,
        )}`,
    );
    console.log(
      `sure ${sure.toFixed(1)}: right ${part(orders, right)} % (${each.join(", ")}), wrong ${part(orders, wrong)} %, wishes taken for orders ${part(wishes, told)} %`,
    );
  }
  return got;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (process.argv.includes("--measure")) {
    const { EAR } = await import("../dist/ear-numbers.js");
    measured(earFrom(EAR));
  } else {
    const began = Date.now();
    const numbers = packed(learned());
    if (to !== "-")
      writeFileSync(
        to,
        "// Written by scripts/train-ear.mjs from the sentences in scripts/ear/. Not by hand.\n" +
          'import type { EarNumbers } from "./ear.js";\n\n' +
          `// prettier-ignore\nexport const EAR: EarNumbers = ${JSON.stringify(numbers, null, 1)};\n`,
      );
    console.log(
      `${numbers.means.length} meanings, ${Math.round((ROWS * WIDE) / 5120)} KB, ${Math.round((Date.now() - began) / 1000)} s`,
    );
    measured(earFrom(numbers));
  }
}
