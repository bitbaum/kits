/**
 * The drums of a bar, as they were heard: where in its sixteen steps the low
 * drum strikes, where the snare or clap, where the high ones.
 *
 * Two records at the same speed and of neighbouring kinds can still not follow
 * each other without the floor noticing, and this is the measurable reason. A
 * techno record strikes low on all four beats; a dubstep record strikes low
 * once and answers with one snare half a bar later, so at the same speed it
 * moves half as fast; drum and bass puts the snare on two and four and the low
 * drum between the beats. Speed, key and colour of sound say nothing of that.
 *
 * It is measured, not looked up: three bands of the recording (below 120 Hz,
 * 1 to 4.5 kHz, above 7 kHz), how far each rises at every sixteenth of every
 * bar the beat grid knows, averaged over the record. Which beat of the bar is
 * its first is the least sure thing a machine hears in music, so everything
 * that is read from a pattern is the same whichever of its four beats it is
 * taken to begin on.
 */
import type { Heard } from "./hear.js";

/** Steps to a bar: sixteenths of a bar of four. */
export const BAR_STEPS = 16;

/** Per step 0 to 1, of the strongest stroke of all three. */
export type BarBeat = { low: number[]; snare: number[]; high: number[] };

/**
 * four    the low drum on all four beats (house, techno, trance, disco)
 * back    snare or clap on two beats of the bar, the low drum not on all four (breakbeat, drum and bass, hip hop, rock)
 * half    one snare to a bar: it moves at half its speed (dubstep, trap)
 * free    drums, and none of these
 */
export type BarKind = "four" | "back" | "half" | "free";

/** One pole after another, twice: enough to tell a bass drum from a cymbal. */
function band(x: Float32Array, rate: number, from: number, to: number): Float32Array {
  const out = new Float32Array(x.length);
  const lp = (hz: number) => 1 - Math.exp((-2 * Math.PI * hz) / rate);
  const [a, b] = [to < rate / 2 ? lp(to) : 1, from > 0 ? lp(from) : 0];
  let [l1, l2, h1, h2] = [0, 0, 0, 0];
  for (let i = 0; i < x.length; i++) {
    const v = x[i] as number;
    // below `to`
    l1 += a * (v - l1);
    l2 += a * (l1 - l2);
    // and of that, what is above `from`
    h1 += b * (l2 - h1);
    h2 += b * (h1 - h2);
    out[i] = l2 - h2;
  }
  return out;
}

/**
 * How far the loudness of a band rises, every `hop` samples, against what it
 * was `over` hops before, both taken over that many hops. A low note swings
 * slowly: measured finer than its own wave, its loudness would rise and fall
 * with every swing, and a bass that hums on would look like a drum.
 */
function rises(x: Float32Array, hop: number, over: number): Float32Array {
  const n = Math.floor(x.length / hop);
  const energy = new Float64Array(n + 1);
  for (let k = 0; k < n; k++) {
    let e = 0;
    for (let i = k * hop; i < (k + 1) * hop; i++) e += (x[i] as number) ** 2;
    energy[k + 1] = (energy[k] as number) + e;
  }
  const level = (k: number) =>
    Math.sqrt(
      ((energy[k + 1] as number) - (energy[Math.max(0, k + 1 - over)] as number)) / (over * hop),
    );
  const up = new Float32Array(n);
  for (let k = over; k < n; k++) up[k] = Math.max(0, level(k) - level(k - over));
  return up;
}

/**
 * The pattern of a recording (`x`, one channel) whose beats and bars are known.
 * Null where it is not counted in four, or fewer than eight of its bars are known.
 */
export function barBeatOf(
  x: Float32Array,
  rate: number,
  h: Pick<Heard, "beats" | "downs" | "metre">,
): BarBeat | null {
  if (h.metre !== 4) return null;
  const hop = Math.max(1, Math.round(rate * 0.004));
  // 28 ms for the low drum (more than one swing of a note of 40 Hz), 8 ms for what is above it
  const bands = [
    rises(band(x, rate, 0, 120), hop, 7),
    rises(band(x, rate, 1000, 4500), hop, 2),
    rises(band(x, rate, 7000, rate), hop, 2),
  ];
  const sums = bands.map(() => new Float64Array(BAR_STEPS));
  let bars = 0;
  for (const d of h.downs) {
    if (d + 4 >= h.beats.length) break;
    bars++;
    for (let s = 0; s < BAR_STEPS; s++) {
      const beat = d + (s >> 2);
      const [from, to] = [h.beats[beat] as number, h.beats[beat + 1] as number];
      const step = (to - from) / 4;
      const at = from + (s & 3) * step;
      const [lo, hi] = [
        Math.max(0, Math.round(((at - 0.3 * step) * rate) / hop)),
        Math.round(((at + 0.3 * step) * rate) / hop),
      ];
      bands.forEach((up, k) => {
        let most = 0;
        for (let i = lo; i <= hi && i < up.length; i++) most = Math.max(most, up[i] as number);
        (sums[k] as Float64Array)[s]! += most;
      });
    }
  }
  if (bars < 8) return null;
  // what is there at every step is no stroke: a bass that hums on, a cymbal that never stops
  for (const b of sums) {
    const floor = [...b].sort((p, q) => p - q)[BAR_STEPS / 2] as number;
    for (let s = 0; s < BAR_STEPS; s++) b[s] = Math.max(0, (b[s] as number) - floor);
  }
  // each band on its own scale first: a bass drum moves far more air than a cymbal
  const own = sums.map((b) => Math.max(...b));
  const all = Math.max(...own);
  if (!(all > 0)) return null;
  const [low, snare, high] = sums.map((b, k) => {
    // a band that hardly rises anywhere has no drum in it: its noise is not a pattern
    const weight = (own[k] as number) / all < 0.02 ? 0 : Math.sqrt((own[k] as number) / all);
    return Array.from(b, (v) => (own[k] ? (weight * v) / (own[k] as number) : 0));
  }) as [number[], number[], number[]];
  // a grid is often a sixteenth or an eighth off the drum it was found from: kept as it sounds, the drums on the beats
  const from = fallsOn({ low, snare });
  const turned = (l: number[]) => l.map((_, s) => l[(s + from) % BAR_STEPS] as number);
  return { low: turned(low), snare: turned(snare), high: turned(high) };
}

/**
 * As 48 characters, 0 to z (36 steps each): sixteen low, sixteen snare,
 * sixteen high. Ten steps are too few: what kind of bar it is hangs on which
 * strokes are more than half as strong as the strongest, and a pattern read
 * back from ten steps said something else than the one that was measured.
 */
export const packBarBeat = (b: BarBeat): string =>
  [b.low, b.snare, b.high]
    .map((l) => l.map((v) => Math.round(35 * Math.min(1, Math.max(0, v))).toString(36)).join(""))
    .join("");

export function unpackBarBeat(s: string | undefined): BarBeat | null {
  if (!s || !/^[0-9a-z]{48}$/.test(s)) return null;
  const part = (k: number) => Array.from(s.slice(16 * k, 16 * k + 16), (c) => parseInt(c, 36) / 35);
  return { low: part(0), snare: part(1), high: part(2) };
}

function onBeats(l: readonly number[], from = 0): number[] {
  return [0, 4, 8, 12].map((s) => l[(s + from) % BAR_STEPS] as number);
}
function sum(l: readonly number[]): number {
  return l.reduce((s, v) => s + v, 0);
}
/** The sixteenth on which the drums fall: where low and snare together are strongest on four steps a beat apart. */
function fallsOn(b: Pick<BarBeat, "low" | "snare">): number {
  const on = (r: number) => sum(onBeats(b.low, r)) + sum(onBeats(b.snare, r));
  return [0, 1, 2, 3].reduce((best, r) => (on(r) > on(best) ? r : best));
}

/**
 * What kind of bar it is: read the same whichever of its four beats it begins
 * on, and wherever within a beat the grid has put its strokes (a grid is often
 * a sixteenth early or late against the drum it was found from).
 */
export function barKind(b: BarBeat): BarKind {
  const from = fallsOn(b);
  const low = onBeats(b.low, from);
  const lowMost = Math.max(...b.low);
  // on all four, and nowhere stronger than there
  if (
    lowMost > 0.25 &&
    Math.min(...low) >= 0.45 * Math.max(...low) &&
    Math.max(...low) >= 0.7 * lowMost
  )
    return "four";
  const snareMost = Math.max(...b.snare);
  if (snareMost < 0.15) return "free";
  const hits = onBeats(b.snare, from).map((v) => v >= 0.6 * snareMost);
  const n = hits.filter(Boolean).length;
  if (n === 1) return "half";
  if (n === 2 && hits[0] === hits[2]) return "back";
  return "free";
}

/**
 * How much the low drum stands on all four beats, 0 to 1: how even its four
 * strokes are, times how much of all the low drum they are. Measured over the
 * catalogue it is the one number of a pattern that tells kinds of music apart
 * (house 0.65 and more, most techno from 0.3 on, dubstep and drum and bass 0
 * with an exception each); how alike two whole patterns look does not: two
 * techno records are no more alike by that than a techno and a dubstep record.
 */
export function floorOf(b: BarBeat): number {
  const all = sum(b.low);
  if (!all) return 0;
  return Math.max(
    ...[0, 1, 2, 3].map((r) => {
      const on = onBeats(b.low, r);
      return (Math.min(...on) / (Math.max(...on) || 1)) * (sum(on) / all);
    }),
  );
}

/**
 * How alike two bars move, 0 to 1: whether the low drum of both stands on the
 * floor, and whether they are bars of one kind.
 */
export function barFit(a: BarBeat, b: BarBeat): number {
  const [ka, kb] = [barKind(a), barKind(b)];
  const kinds = ka === kb || ka === "free" || kb === "free" ? 0 : 0.25;
  return Math.max(0, 1 - Math.abs(floorOf(a) - floorOf(b)) - kinds);
}

/** The same two questions asked of what the catalogue keeps (`sound.bar`): null where one of them has no pattern. */
export function barsAlike(
  a: { sound?: { bar?: string } | undefined },
  b: { sound?: { bar?: string } | undefined },
): { fit: number; kinds: [BarKind, BarKind]; floor: [number, number] } | null {
  const [x, y] = [unpackBarBeat(a.sound?.bar), unpackBarBeat(b.sound?.bar)];
  return x && y
    ? { fit: barFit(x, y), kinds: [barKind(x), barKind(y)], floor: [floorOf(x), floorOf(y)] }
    : null;
}
