/**
 * Harmony: what sounds in each bar of a recording, how hands lay it on keys, and
 * how one manner or another would colour it.
 */
import type { Heard } from "./hear.js";

/** What sounds for a while: the bass, and the classes over it, the root of the chord first. */
export type Harmony = { root: number; tones: number[] };

/** The bars of a phrase as harmony, already moved by the style's shift; `every`: beats one chord lasts, a bar. */
export function harmonyOf(
  h: Heard,
  from: number,
  beats: number,
  shift: number,
  every: number = h.metre,
): Harmony[] {
  const out: Harmony[] = [];
  for (let b = 0; b < beats; b += every) {
    const sum = new Array<number>(12).fill(0);
    const lows = new Array<number>(12).fill(0);
    for (let i = b; i < b + every; i++) {
      const at = Math.min(h.chroma.length - 1, from + i);
      (h.chroma[at] as number[]).forEach((x, k) => (sum[k] = (sum[k] as number) + x));
      lows[h.low[at] as number] = (lows[h.low[at] as number] as number) + (i === b ? 1.6 : 1);
    }
    const top = Math.max(...sum) || 1;
    // the chord that explains most of what sounds, the bass counting extra
    let best: number[] = [0, 4, 7];
    let score = -Infinity;
    for (let r = 0; r < 12; r++)
      for (const shape of [
        [0, 4, 7],
        [0, 3, 7],
        [0, 3, 6],
      ]) {
        const t = shape.map((x) => (r + x) % 12);
        const s =
          t.reduce((a, x) => a + (sum[x] as number) / top, 0) -
          0.34 * sum.reduce((a, x, k) => a + (t.includes(k) ? 0 : x / top), 0) +
          (0.3 * (lows[r] as number)) / every -
          (shape[2] === 6 ? 0.25 : 0);
        if (s > score) {
          score = s;
          best = t;
        }
      }
    const deep = lows.indexOf(Math.max(...lows));
    // a seventh or a ninth only where the recording itself has it
    const more = sum
      .map((x, k) => ({ x: x / top, k }))
      .filter(({ x, k }) => x > 0.72 && !best.includes(k))
      .sort((a, b) => b.x - a.x)
      .slice(0, 1);
    const move = (k: number) => (((k + shift) % 12) + 12) % 12;
    out.push({
      root: move(best.includes(deep) ? deep : (best[0] as number)),
      tones: [...best, ...more.map((m) => m.k)].map(move),
    });
  }
  return out;
}

/** Each chord near the hands' last place. */
export function voiced(chords: Harmony[], middle = 60): number[][] {
  let hands: number[] = [];
  return chords.map(({ tones }) => {
    const centre = hands.length ? hands.reduce((a, b) => a + b, 0) / hands.length : middle;
    const aim = (centre * 2 + middle) / 3;
    hands = [...new Set(tones)].map((t, i) => {
      const goal = aim + (i - (tones.length - 1) / 2) * 4;
      return t + 12 * Math.round((goal - t) / 12);
    });
    return (hands = [...new Set(hands)].sort((a, b) => a - b));
  });
}

const mod = (n: number) => ((n % 12) + 12) % 12;
/** The seven classes of a key; in a minor one the leading note belongs to it as well. */
export const scaleOf = (key: { root: number; minor: boolean }): number[] =>
  (key.minor ? [0, 2, 3, 5, 7, 8, 10] : [0, 2, 4, 5, 7, 9, 11]).map((x) => mod(x + key.root));

/** What a manner adds to plain chords. */
export type Colour = "sevenths" | "sixths" | "jazz" | "chromatic";

/**
 * The same harmony in another light. `sung`: the class of the note the tune has in
 * each of them, or null: a colour never lies a semitone beside it.
 */
export function coloured(
  chords: readonly Harmony[],
  colour: Colour | undefined,
  key: { root: number; minor: boolean },
  sung: readonly (number | null)[] = [],
): Harmony[] {
  if (!colour) return [...chords];
  const scale = scaleOf(key);
  if (colour === "chromatic") return thirdsApart(chords, sung);
  return chords.map((c, i) => {
    const r = c.tones[0] as number;
    const third = c.tones.find((t) => mod(t - r) === 3 || mod(t - r) === 4) ?? mod(r + 4);
    const fifth = c.tones.find((t) => mod(t - r) === 7 || mod(t - r) === 6) ?? mod(r + 7);
    const minor = mod(third - r) === 3;
    const five = !minor && r === mod(key.root + 7);
    const free = (t: number) => {
      const s = sung[i];
      return s === null || s === undefined || (mod(t - s) !== 1 && mod(s - t) !== 1);
    };
    /** The one of two notes that is in the key. */
    const within = (a: number, b: number) => (scale.includes(mod(r + a)) ? mod(r + a) : mod(r + b));
    const add = (tones: number[], more: number[]) => [
      ...tones,
      ...more.filter((t) => free(t) && !tones.includes(t)),
    ];
    if (colour === "sevenths")
      return { ...c, tones: add([third, fifth], [five || minor ? mod(r + 10) : within(11, 10)]) };
    if (colour === "sixths")
      return {
        ...c,
        tones: add(
          [r, third, fifth],
          minor ? [mod(r + 10), within(2, 5)] : [mod(r + 9), mod(r + 2)],
        ),
      };
    // jazz: the root belongs to the bass; the third and the seventh say what it is
    if (five) return { root: r, tones: add([third, mod(r + 10)], [mod(r + 2), mod(r + 9)]) };
    if (mod(fifth - r) === 6) return { root: r, tones: add([third, fifth, mod(r + 10)], []) };
    return minor
      ? { root: r, tones: add([third, mod(r + 10)], [fifth, mod(r + 2)]) }
      : { root: r, tones: add([third, fifth], [within(11, 9), mod(r + 2)]) };
  });
}

/**
 * Chords that have hardly a note in common, one after the other, and each holds the
 * note that is sung: how they wrote in Ferrara about 1600. Where a line of four ends
 * the piece's own chord is heard, in major.
 */
function thirdsApart(chords: readonly Harmony[], sung: readonly (number | null)[]): Harmony[] {
  let last: { root: number; minor: boolean } | null = null;
  return chords.map((c, i) => {
    const own = c.tones[0] as number;
    const rests = i % 8 === 7 || i === 0;
    const s = sung[i] ?? c.tones[i % c.tones.length] ?? own;
    let best = { root: own, minor: false };
    let least = Infinity;
    for (let root = 0; root < 12; root++)
      for (const minor of [false, true]) {
        const tones = [root, mod(root + (minor ? 3 : 4)), mod(root + 7)];
        if (!tones.includes(s)) continue;
        const by = last ? mod(root - last.root) : 0;
        const cost =
          (minor ? 0.35 : 0) +
          0.5 * c.tones.slice(0, 3).filter((t) => !tones.includes(t)).length * (rests ? 3 : 0.55) +
          (last && !rests
            ? by === 0
              ? 0.9
              : by === 3 || by === 4 || by === 8 || by === 9
                ? -0.5
                : by === 1 || by === 11
                  ? -0.15
                  : by === 6
                    ? 0.5
                    : 0.1
            : 0);
        if (cost < least) {
          least = cost;
          best = { root, minor };
        }
      }
    last = best;
    return {
      root: best.root,
      tones: [best.root, mod(best.root + (best.minor ? 3 : 4)), mod(best.root + 7)],
    };
  });
}
