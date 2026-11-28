/**
 * How good are the checks? Measured, not asserted: take real series, plant the
 * mistakes publishers actually make into them one at a time, and count how many
 * the checks catch and how many true figures they wrongly doubt.
 *
 * Pure and seeded: the same series and seed give the same score, so a change to
 * a rule shows as a change in these numbers.
 */
import { assessSeries, stateOf, type Observation, type SeriesContext } from "./checks.js";

/** The mistakes planted, each one a way a published figure really goes wrong. */
export const PLANTED = {
  /** An empty cell exported as 0. */
  zero: () => 0,
  /** A decimal point one place off. */
  times10: (v: number) => v * 10,
  tenth: (v: number) => v / 10,
  /** A unit mix-up: thousands for units, per cent for a ratio. */
  times100: (v: number) => v * 100,
  times1000: (v: number) => v * 1000,
  /** A sign lost or added. */
  signFlip: (v: number) => -v,
  /** Two leading digits swapped (31.2 read as 13.2). */
  digitSwap: (v: number) => {
    const digits = Math.abs(v).toExponential(6);
    const swapped = digits[2]! + "." + digits[0]! + digits.slice(3);
    return Math.sign(v) * Number(swapped);
  },
} as const;

export type PlantedKind = keyof typeof PLANTED;

export interface BenchmarkSeries {
  id: string;
  observations: Observation[];
  context?: SeriesContext;
}

export interface BenchmarkScore {
  /** Per planted mistake: how many were planted, held, and at least marked. */
  planted: Record<PlantedKind, { planted: number; held: number; marked: number }>;
  /** The same split by where in the series the mistake sat. */
  atNewest: { planted: number; held: number; marked: number };
  inside: { planted: number; held: number; marked: number };
  /** True figures, untouched, that the checks held or marked anyway. */
  clean: { figures: number; held: number; marked: number };
}

/** A small seeded generator (mulberry32): the benchmark must not change between runs. */
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const tally = () => ({ planted: 0, held: 0, marked: 0 });

/**
 * Scores the checks on `series`, taken as true. `perSeries` mistakes of each
 * kind are planted into each series that is long enough, one at a time.
 */
export function runBenchmark(
  series: readonly BenchmarkSeries[],
  {
    seed = 1,
    perSeries = 2,
    minLength = 8,
  }: { seed?: number; perSeries?: number; minLength?: number } = {},
): BenchmarkScore {
  const random = seeded(seed);
  const kinds = Object.keys(PLANTED) as PlantedKind[];
  const score: BenchmarkScore = {
    planted: Object.fromEntries(kinds.map((k) => [k, tally()])) as BenchmarkScore["planted"],
    atNewest: tally(),
    inside: tally(),
    clean: { figures: 0, held: 0, marked: 0 },
  };
  for (const s of series) {
    const points = [...s.observations].sort((a, b) => a.period - b.period);
    const doubts = assessSeries(points, s.context);
    score.clean.figures += points.length;
    for (const d of doubts) {
      const state = stateOf(d.likelihood);
      if (state === "held") score.clean.held += 1;
      else if (state === "flagged") score.clean.marked += 1;
    }
    if (points.length < minLength) continue;
    // A series the checks already doubt is not a clean bed to plant in.
    if (doubts.length > 0) continue;
    for (const kind of kinds) {
      for (let n = 0; n < perSeries; n += 1) {
        // Half the mistakes sit at the newest figure, where a reader looks first.
        const newest = random() < 0.5;
        const at = newest ? points.length - 1 : 1 + Math.floor(random() * (points.length - 2));
        const truth = points[at]!.value;
        const wrong = PLANTED[kind](truth);
        if (!Number.isFinite(wrong) || wrong === truth) continue;
        const planted = points.map((p, i) => (i === at ? { ...p, value: wrong } : p));
        const found = assessSeries(planted, s.context).find((d) => d.period === points[at]!.period);
        const state = found ? stateOf(found.likelihood) : "published";
        for (const bucket of [score.planted[kind], newest ? score.atNewest : score.inside]) {
          bucket.planted += 1;
          if (state === "held") bucket.held += 1;
          if (state !== "published") bucket.marked += 1;
        }
      }
    }
  }
  return score;
}
