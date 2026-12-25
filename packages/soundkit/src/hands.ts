/**
 * How hands go over a harmony: figures that people have played for centuries, from
 * a slow waltz to a walking bass. Each is a few rules over a chord, its bass and
 * the scale it stands in. They are nobody's; what is somebody's is the tune, and
 * that comes from the piece.
 */

/** One harmony for as long as it lasts within a bar. */
export type Span = {
  beats: number;
  /** The bass, and the bass of the harmony after it. */
  root: number;
  next: number;
  /** The chord under the hand, from the lowest note up, and its classes. */
  hand: readonly number[];
  tones: readonly number[];
  /** The classes of the key. */
  scale: readonly number[];
  /** Another harmony than the one before. */
  fresh: boolean;
  /** Which it is, from 0. */
  nth: number;
  /** Seconds a beat lasts: a figure has more notes to a beat where that is long. */
  beat: number;
  chance: () => number;
};
type Put = (at: number, beats: number, note: number, loud: number) => void;
type Hand = (s: Span, put: Put) => void;

const classOf = (n: number) => ((n % 12) + 12) % 12;
/** The parts of a beat that come nearest to so many notes a second. */
const parts = (s: Span, aSecond: number, of: readonly number[]): number =>
  of.reduce((a, x) =>
    Math.abs(Math.log(x / s.beat / aSecond)) < Math.abs(Math.log(a / s.beat / aSecond)) ? x : a,
  );
/** The notes of a chord from one key to another. */
const between = (tones: readonly number[], from: number, to: number): number[] => {
  const l: number[] = [];
  for (let n = from; n <= to; n++) if (tones.includes(classOf(n))) l.push(n);
  return l;
};
/** So many steps along a scale, up or down. */
export function along(note: number, steps: number, scale: readonly number[]): number {
  let n = note;
  for (let left = Math.abs(steps); left > 0;) {
    n += Math.sign(steps);
    if (scale.includes(classOf(n))) left--;
  }
  return n;
}
/** Up and down again: 0 1 2 3 2 1 0 1 … */
const toAndFro = (i: number, n: number) => {
  if (n < 2) return 0;
  const x = i % (2 * n - 2);
  return x < n ? x : 2 * n - 2 - x;
};
const fifthOf = (s: Span) =>
  s.tones.includes(classOf(s.root + 7))
    ? s.root + 7
    : s.tones.includes(classOf(s.root + 5))
      ? s.root + 5
      : s.root + 12;

const FIGURE = {
  /** The bass has the one; the chord comes after it and stays. */
  waltz(s, put) {
    const roll = 0.011 / s.beat; // the fingers do not land together
    const strike = (at: number, beats: number, loud: number) =>
      s.hand.forEach((n, i) => put(at + i * roll, beats - i * roll, n, loud));
    if (s.beats === 4) {
      strike(1, 1, 0.42);
      strike(2, 2, 0.34);
    } else if (s.beats > 1) strike(1, s.beats - 1, 0.42);
    else strike(0, 1, 0.34);
  },
  /** An open hand that goes up from the bass and comes back, in the pedal. */
  broken(s, put) {
    const per = parts(s, 4.3, [2, 3, 4]);
    // no thirds down there: they are mud
    const open = between(s.tones, s.root + 5, s.root + 31).filter(
      (n) => n > 47 || n === fifthOf(s) || classOf(n - s.root) === 0,
    );
    const wide = Math.min(open.length, s.beats * per > 6 ? 5 : 4);
    for (let i = 1; i < s.beats * per; i++) {
      const at = i / per;
      put(at, s.beats - at + 0.05, open[toAndFro(i - 1, wide)] as number, i % per ? 0.31 : 0.36);
    }
  },
  /** Lowest, highest, middle, highest: an accompaniment that is nowhere heavy. */
  alberti(s, put) {
    const per = parts(s, 5.2, [2, 4]);
    const [low, mid, top] = s.hand as [number, number, number];
    for (let i = 0; i < s.beats * per; i++)
      put(
        i / per,
        1.05 / per,
        [low, top ?? mid ?? low, mid ?? low, top ?? mid ?? low][i % 4] as number,
        i % 4 ? 0.34 : 0.42,
      );
  },
  /** Great chords that swing between two places and ring on, one over the other. */
  bells(s, put) {
    const per = parts(s, 1.9, [1, 2]);
    const n = s.beats * per;
    const roll = 0.014 / s.beat;
    for (let i = 0; i < n; i++) {
      const at = i / per;
      const high = i % 2 === 1;
      s.hand.forEach((note, k) =>
        put(
          at + k * roll,
          Math.min(2.4 / per, s.beats - at) - k * roll,
          note + (high ? 12 : 0),
          high ? 0.36 : i ? 0.42 : 0.5,
        ),
      );
    }
  },
  /** Three notes that lie close, round and round. */
  triplets(s, put) {
    const per = parts(s, 3.4, [3, 6]);
    const three = s.hand.slice(0, 3);
    for (let i = 0; i < s.beats * per; i++)
      put(i / per, 1.6 / per, three[i % three.length] as number, i % 3 ? 0.27 : 0.32);
  },
  /** A voice that never rests: over the chord, then along the scale to where the next beat begins. */
  runs(s, put) {
    const per = parts(s, 6.2, [2, 4]);
    let from = s.hand[s.nth % s.hand.length] as number;
    for (let b = 0; b < s.beats; b++) {
      const goal = s.hand[(s.nth + b + 1 + (s.chance() < 0.3 ? 1 : 0)) % s.hand.length] as number;
      const over = s.hand.filter((n) => n !== from);
      const way = goal >= from ? 1 : -1;
      const four =
        (b + s.nth) % 2 === 0
          ? [from, over[0] ?? from, over[1] ?? from, over[0] ?? from]
          : Math.abs(goal - from) > 4
            ? [0, 1, 2, 3].map((k) => along(from, k * way, s.scale))
            : [from, along(from, 1, s.scale), from, along(from, -1, s.scale)];
      for (let i = 0; i < per; i++)
        put(b + i / per, 0.94 / per, four[per === 4 ? i : i * 2] as number, i ? 0.38 : 0.46);
      from = goal;
    }
  },
  /** Up through all of it and down again, soft, and nothing is damped. */
  ripples(s, put) {
    const per = parts(s, 7.6, [3, 4, 6, 8]);
    const l = between(s.tones, 55, 89);
    const n = s.beats * per;
    for (let i = 0; i < n; i++) {
      const up = 1 - Math.abs((2 * i) / n - 1);
      put(i / per, 2.4, l[Math.round(up * (l.length - 1))] as number, 0.17 + 0.17 * up);
    }
  },
  /** Bows that shake on every note of the chord. */
  tremolo(s, put) {
    const per = parts(s, 7.6, [2, 3, 4]);
    for (let i = 0; i < s.beats * per; i++)
      for (const n of s.hand)
        put(i / per, 0.86 / per, n, (i % per ? 0.36 : 0.52) + (0.08 * i) / (s.beats * per));
  },
  /** Light, off the beat of the bass. */
  plucks(s, put) {
    for (let b = 0; b < s.beats; b++)
      if (s.beats === 3 ? b : b % 2) for (const n of s.hand) put(b, 0.5, n, 0.34);
  },
  /** A few notes that come round, counted in threes against the bar, and slowly get more. */
  circles(s, put) {
    const per = parts(s, 4.6, [2, 3, 4]);
    const n = s.beats * per;
    const more = Math.floor(s.nth / 4) % 4;
    for (let i = 0; i < n; i++) {
      const at = i + s.nth * n;
      const note =
        s.hand[[0, 1, 2, 1][(at * (more > 1 ? 3 : 1)) % 4] as number] ?? (s.hand[0] as number);
      put(i / per, 1.3 / per, note, i % 3 ? 0.33 : 0.43);
      if (more && i % 3 === more - 1) put(i / per, 1.1 / per, note + 12, 0.27);
    }
  },
  /** Short chords where nobody expects them. */
  comping(s, put) {
    const all: [number, number][][] = [
      [
        [0, 0.9],
        [1.5, 0.45],
      ],
      [
        [1.5, 0.45],
        [3, 0.8],
      ],
      [[0.5, 1.4]],
      [
        [0, 0.4],
        [2.5, 1.2],
      ],
      [
        [1, 0.4],
        [2.5, 0.5],
      ],
    ];
    for (const [at, beats] of all[Math.floor(s.chance() * all.length)] as [number, number][])
      if (at < s.beats)
        for (const n of s.hand) put(at, Math.min(beats, s.beats - at), n, at % 1 ? 0.44 : 0.38);
  },
  /** Every beat, short and hard; some bars go three, three and two. */
  marcato(s, put) {
    const pushed = s.beats === 4 && s.nth % 4 === 3;
    const where = pushed ? [0, 1.5, 3] : Array.from({ length: s.beats }, (_, b) => b);
    for (const at of where)
      for (const n of s.hand) put(at, 0.34, n, pushed ? 0.56 : at % 2 ? 0.38 : 0.52);
  },
  /** The thumb has the bass; three fingers go up and come back. */
  fingers(s, put) {
    const per = parts(s, 5.4, [2, 3, 4]);
    const n = s.beats * per;
    const round = per === 3 ? 6 : 8;
    const order = per === 3 ? [-1, 0, 1, 2, 1, 0] : [-1, 0, 1, 2, -1, 2, 1, 0];
    for (let i = 0; i < n; i++) {
      const k = order[i % round] as number;
      if (k >= 0 && s.hand[k]) put(i / per, Math.min(2, s.beats - i / per), s.hand[k], 0.36);
    }
  },
} as const satisfies Record<string, Hand>;
export type Figure = keyof typeof FIGURE;

const LINE = {
  /** One note a bar, deep, and the fifth where nothing has changed. */
  low(s, put) {
    put(
      0,
      s.beats,
      s.fresh || s.nth % 2 === 0 ? s.root : fifthOf(s) > s.root + 7 ? s.root : fifthOf(s),
      0.68,
    );
  },
  /** Two keys an octave apart, held. */
  octaves(s, put) {
    if (!s.fresh && s.nth % 2) return;
    put(0, s.beats * (s.fresh ? 1 : 2), s.root, 0.6);
    if (s.root - 12 >= 24) put(0, s.beats * (s.fresh ? 1 : 2), s.root - 12, 0.5);
  },
  /** A second voice: on every beat a step nearer to the next bass. */
  steps(s, put) {
    let last = s.root;
    for (let b = 0; b < s.beats; b++) {
      const left = s.beats - b;
      const far = s.next - last;
      const note =
        b === 0
          ? s.root
          : Math.abs(far) < 2
            ? // it is there already: round the chord
              ([fifthOf(s), s.root + 12, fifthOf(s)][(b - 1) % 3] as number)
            : along(
                last,
                Math.sign(far) * Math.max(1, Math.round(Math.abs(far) / 1.75 / left)),
                s.scale,
              );
      const busy = b % 2 === 1 && s.chance() < 0.55;
      put(b, busy ? 0.47 : 0.94, note, b ? 0.52 : 0.6);
      if (busy) put(b + 0.5, 0.47, along(note, far < 0 ? -1 : 1, s.scale), 0.46);
      last = note;
    }
  },
  /** The same note, twice a beat. */
  beats(s, put) {
    for (let i = 0; i < s.beats * 2; i++) put(i / 2, 0.42, s.root, i % 2 ? 0.5 : 0.66);
  },
  /** One, and the chord does the rest. */
  oom(s, put) {
    put(0, 0.9, s.root, 0.72);
    if (s.beats === 4) put(2, 0.9, fifthOf(s), 0.6);
  },
  /** Every beat a note, and the last one leans on the next bar. */
  walk(s, put) {
    const l = between(s.tones, s.root, s.root + 12);
    let last = s.root;
    for (let b = 0; b < s.beats; b++) {
      const note =
        b === 0
          ? s.root
          : b === s.beats - 1
            ? s.next +
              (s.chance() < 0.5 ? -1 : 1) +
              (s.next - last > 8 ? -12 : last - s.next > 8 ? 12 : 0)
            : (l[Math.min(l.length - 1, b + (s.chance() < 0.4 ? 1 : 0))] ?? s.root);
      put(b, 0.92, note, b % 2 ? 0.66 : 0.58);
      if (b && s.chance() < 0.12) put(b + 0.5, 0.35, note, 0.34);
      last = note;
    }
  },
  /** Three, three and two. */
  tango(s, put) {
    if (s.beats === 4) {
      put(0, 1.4, s.root, 0.68);
      put(1.5, 1.4, fifthOf(s), 0.58);
      put(3, 0.9, s.nth % 2 ? s.next - 1 : s.root, 0.6);
    } else {
      put(0, 0.9, s.root, 0.66);
      if (s.beats > 2) put(2, 0.8, fifthOf(s), 0.5);
    }
  },
} as const satisfies Record<string, Hand>;
export type Line = keyof typeof LINE;

export const isFigure = (x: string | undefined): x is Figure => !!x && Object.hasOwn(FIGURE, x);
export const isLine = (x: string | undefined): x is Line => !!x && Object.hasOwn(LINE, x);
export const figure = (how: Figure, s: Span, put: Put): void => FIGURE[how](s, put);
export const line = (how: Line, s: Span, put: Put): void => LINE[how](s, put);
