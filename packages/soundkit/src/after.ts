/**
 * New music that moves as other music does. Its harmony is walked with the chances of
 * the recordings it comes after (habits.ts), so that it arrives where a line has to end;
 * its tune is one short idea that comes back over other chords, is led on, and closes.
 * No note of theirs is taken.
 */
import type { Note } from "./compose.js";
import type { Common, Moves } from "./habits.js";
import { scaleOf, type Harmony } from "./harmony.js";

const mod = (n: number) => ((n % 12) + 12) % 12;
type Chance = () => number;
type Key = { root: number; minor: boolean };

/** What follows what in most music: it is asked where the recordings say little, and every chord has a way home in it. */
const COMMON: [Moves, Moves] = [
  {
    "0": { "0": 2, "5": 3, "7": 3, "9m": 2, "2m": 2, "4m": 1 },
    "2m": { "7": 4, "5": 1, "0": 1, "9m": 1 },
    "4m": { "9m": 3, "5": 3, "2m": 1 },
    "5": { "0": 3, "7": 3, "2m": 1, "5": 1 },
    "7": { "0": 5, "9m": 2, "5": 1, "7": 1 },
    "9m": { "5": 3, "2m": 2, "7": 1, "4m": 1 },
  },
  {
    "0m": { "0m": 2, "5m": 3, "8": 3, "7": 2, "10": 2, "3": 2 },
    "3": { "8": 2, "10": 2, "5m": 1, "0m": 1 },
    "5m": { "0m": 3, "7": 3, "10": 1 },
    "7": { "0m": 5, "8": 2 },
    "8": { "10": 2, "5m": 2, "3": 2, "7": 1, "0m": 1 },
    "10": { "3": 3, "0m": 2, "8": 1 },
  },
];

/** The chances of a key: what was heard, over what is common. A chord heard once in a while is a slip of the ear. */
function chances(h: Common, minor: boolean): Moves {
  const own = h.moves[minor ? 1 : 0];
  const common = COMMON[minor ? 1 : 0];
  const often: Record<string, number> = {};
  let all = 0;
  for (const next of Object.values(own))
    for (const [b, n] of Object.entries(next)) {
      often[b] = (often[b] ?? 0) + n;
      all += n;
    }
  // a recording that leans to both kinds of its home chord is misheard more often than not
  const twin = minor ? "0" : "0m";
  const known = (c: string) => c !== twin && (c in common || (often[c] ?? 0) > all * 0.035);
  const out: Moves = {};
  for (const a of new Set([...Object.keys(common), ...Object.keys(own).filter(known)])) {
    const heard = Object.entries(own[a] ?? {}).filter(([b]) => known(b) && (b in common || own[b]));
    const sum = heard.reduce((x, [, n]) => x + n, 0);
    // the more often a chord was heard, the more its own ways count
    const trust = all ? Math.min(0.8, (sum / all) * 16) : 0;
    const usual = common[a] ?? { [minor ? "0m" : "0"]: 1 };
    const total = Object.values(usual).reduce((x, n) => x + n, 0);
    const row: Record<string, number> = {};
    for (const [b, n] of heard) row[b] = (trust * n) / sum;
    for (const [b, n] of Object.entries(usual)) row[b] = (row[b] ?? 0) + ((1 - trust) * n) / total;
    out[a] = row;
  }
  return out;
}

/** One line of a piece for a machine: what is sung there, how full the drums are, and whether the bass plays. */
export type Line = {
  name: string;
  /** "-" is one without a tune, "a" the idea, "b" the other one. A capital closes. */
  idea: "-" | "a" | "A" | "b";
  drums: 0 | 1 | 2 | 3;
  bass: boolean;
};
type Laid = readonly [name: string, idea: Line["idea"], drums: Line["drums"], first: number];
/** In the order they are heard; `first`: which of them there are when there is room for only so many. */
const LAID: Record<"song" | "club" | "beat" | "drift", readonly Laid[]> = {
  song: [
    ["Intro", "-", 0, 5],
    ["Tune", "a", 0, 1],
    ["Beat", "A", 1, 7],
    ["Other side", "b", 2, 4],
    ["Full", "A", 2, 2],
    ["Break", "a", 0, 8],
    ["Other side", "b", 3, 9],
    ["Everything", "A", 3, 6],
    ["Outro", "-", 0, 3],
  ],
  club: [
    ["Intro", "-", 1, 3],
    ["Beat", "-", 2, 7],
    ["Tune", "a", 2, 1],
    ["Drop", "A", 3, 2],
    ["Break", "b", 0, 5],
    ["Rise", "a", 1, 9],
    ["Drop", "A", 3, 8],
    ["Other side", "b", 2, 10],
    ["Everything", "A", 3, 6],
    ["Outro", "-", 1, 4],
  ],
  beat: [
    ["Intro", "-", 0, 6],
    ["Tune", "a", 2, 1],
    ["Beat", "A", 2, 2],
    ["Other side", "b", 2, 3],
    ["Break", "a", 0, 7],
    ["Flip", "b", 3, 8],
    ["Everything", "A", 3, 4],
    ["Outro", "-", 0, 5],
  ],
  drift: [
    ["Dawn", "-", 0, 5],
    ["Tune", "a", 0, 1],
    ["Low", "A", 0, 2],
    ["Wide", "b", 1, 3],
    ["Wide", "A", 1, 6],
    ["Still", "a", 0, 7],
    ["Dusk", "-", 0, 4],
  ],
};
/** A line has eight bars; one without a tune is over sooner. */
export const barsOf = (idea: string): number => (idea === "-" ? 4 : 8);
/** What a manner makes of about so many bars. */
export function laidOut(form: keyof typeof LAID, bars: number): Line[] {
  const upTo = (n: number) => LAID[form].filter(([, , , first]) => first <= n);
  const off = (n: number) => Math.abs(upTo(n).reduce((x, [, idea]) => x + barsOf(idea), 0) - bars);
  let best = 4;
  for (let n = 5; n <= LAID[form].length; n++) if (off(n) < off(best)) best = n;
  return upTo(best).map(([name, idea, drums]) => ({
    name,
    idea,
    drums,
    bass: drums > 0 || name === "Low",
  }));
}

/** Where a stretch may end that goes on elsewhere: anywhere. */
const lasting = (moves: Moves) => Object.fromEntries(Object.keys(moves).map((c) => [c, 1]));

const drawn = <T>(list: readonly (readonly [T, number])[], chance: Chance): T => {
  let left = chance() * list.reduce((x, [, w]) => x + w, 0);
  for (const [x, w] of list) if ((left -= w) <= 0) return x;
  return (list[list.length - 1] as readonly [T, number])[0];
};

/**
 * Chords for so many bars, from the first to an end. How likely it still is to arrive
 * is reckoned backwards, so every step is one that leads there. Of a dozen such ways
 * the one with the best balance of change and return is taken.
 */
function walk(
  moves: Moves,
  first: string,
  bars: number,
  end: Readonly<Record<string, number>>,
  chance: Chance,
): string[] {
  const names = Object.keys(moves);
  const arrive: Record<string, number>[] = [Object.fromEntries(names.map((n) => [n, end[n] ?? 0]))];
  for (let i = 1; i < bars; i++) {
    const next = arrive[0] as Record<string, number>;
    arrive.unshift(
      Object.fromEntries(
        names.map((n) => [
          n,
          Object.entries(moves[n] as Record<string, number>).reduce(
            (x, [b, p]) => x + p * (next[b] ?? 0),
            0,
          ),
        ]),
      ),
    );
  }
  let best: string[] = [];
  let most = -Infinity;
  for (let k = 0; k < 12; k++) {
    const way = [first];
    let likely = 0;
    for (let i = 1; i < bars; i++) {
      const from = moves[way[i - 1] as string] as Record<string, number>;
      const ahead = arrive[i] as Record<string, number>;
      const open = Object.entries(from).map(([b, p]) => [b, p * (ahead[b] ?? 0)] as const);
      const b = drawn(open, chance);
      likely += Math.log(Math.max(1e-6, from[b] as number));
      way.push(b);
    }
    const still = way.filter((c, i) => i > 1 && c === way[i - 1] && c === way[i - 2]).length;
    const kinds = new Set(way).size;
    const good = likely / bars - still * 0.8 - Math.abs(kinds - Math.min(5, bars * 0.55)) * 0.35;
    if (good > most) [most, best] = [good, way];
  }
  return best;
}

/** Chords, bar by bar, and the lines they make: from which bar, which idea is sung there, and whether it closes. */
export type Plan = {
  chords: Harmony[];
  lines: { from: number; idea: "a" | "b" | null; closes: boolean }[];
  key: Key;
};

/** The harmony of a piece in lines of eight bars (`Line`); `hold`: for how many bars a chord stays at least. */
export function planned(h: Common, key: Key, form: string, chance: Chance, hold = 1): Plan {
  const moves = chances(h, key.minor);
  const home = key.minor ? "0m" : "0";
  /** What leads back: chords that go home, the ones that do it most the likelier. */
  const open: Record<string, number> = {};
  for (const [a, next] of Object.entries(moves)) if (a !== home) open[a] = next[home] ?? 0;
  const away = Object.entries(open).filter(([a]) => a in moves);
  const begin = walk(moves, home, 8, open, chance);
  // the same way for five bars, and then home
  const close = [
    ...begin.slice(0, 4),
    ...walk(moves, begin[4] as string, 4, { [home]: 1 }, chance),
  ];
  const other = chance() < 0.6 ? elsewhere() : walk(moves, drawn(away, chance), 8, open, chance);
  /** The other part in the key that has the same notes, major for minor and minor for major, and the way back. */
  function elsewhere(): string[] {
    const theirs = chances(h, !key.minor);
    const by = key.minor ? 3 : 9;
    const there = walk(theirs, key.minor ? "0" : "0m", 6, lasting(theirs), chance);
    const named = there.map((c) => c.replace(/^\d+/, (d) => String(mod(+d + by))));
    // two bars to come back: a chord that goes home, and before it one that goes there
    const last = drawn(away, chance);
    const before = Object.entries(moves).filter(([c]) => c !== home && c !== last);
    return [
      ...named,
      drawn(
        before.map(([c, next]) => [c, next[last] ?? 0]),
        chance,
      ),
      last,
    ];
  }
  // what lasts two bars is every other step of the way, and the last of them as it is
  const last = (way: readonly string[]) =>
    way.map((_, i) => way[i >= 8 - hold ? 7 : i - (i % hold)] as string);
  const ways: Record<string, string[]> = { a: last(begin), A: last(close), b: last(other) };
  const scale = scaleOf(key);
  const [start, shut] = [ways.a as string[], ways.A as string[]];
  // before the tune begins its chords are there already; the end of it is at home
  const all = [...form].flatMap((x, i) =>
    x !== "-" ? (ways[x] as string[]) : i === form.length - 1 ? shut.slice(4) : start.slice(0, 4),
  );
  // As many bars have a chord of four notes as in theirs, and a chord has the same colour wherever it comes back
  const rich = new Set<string>();
  let left = Math.min(0.75, h.rich) * all.length;
  for (const name of [...new Set(all)]
    .sort()
    .map((x) => [chance(), x] as const)
    .sort((a, b) => a[0] - b[0])
    .map((x) => x[1])) {
    const bars = all.filter((x) => x === name).length;
    if (bars > left * 1.5) continue;
    rich.add(name);
    left -= bars;
  }
  const chord = (name: string): Harmony => {
    const root = mod(key.root + parseInt(name, 10));
    const minor = /[mo]$/.test(name);
    const tones = [root, mod(root + (minor ? 3 : 4)), mod(root + (name.endsWith("o") ? 6 : 7))];
    const seventh = [10, 11].map((x) => mod(root + x)).find((x) => scale.includes(x));
    if (rich.has(name) && seventh !== undefined) tones.push(seventh);
    return { root, tones };
  };
  let from = 0;
  const lines = [...form].map((x) => {
    const line = {
      from,
      idea: x === "-" ? null : (x.toLowerCase() as "a" | "b"),
      closes: x === "A" || x === "-",
    };
    from += barsOf(x);
    return line;
  });
  return { chords: all.map(chord), lines, key };
}

/** How far tunes go on, in most music: what was heard is noisy, a chord's lower notes are taken for the tune now and then. */
const USUAL = [
  0.14, 0.17, 0.25, 0.11, 0.09, 0.07, 0.004, 0.05, 0.012, 0.012, 0.002, 0.001, 0.02,
] as const;

type Slot = { at: number; beats: number };

/** Two bars of rhythm: the first says something, the second lets it end. */
function rhythm(beside: number, metre: number, busy: number, chance: Chance): Slot[] {
  const off = Math.min(0.6, Math.max(0.12, beside));
  const taken = new Set<number>();
  [busy * (0.9 + chance() * 0.3), busy * (0.55 + chance() * 0.3)].forEach((count, bar) => {
    const places = Array.from({ length: metre * 2 }, (_, i) => i / 2);
    const want = Math.max(1, Math.min(metre * 2 - bar * 2, Math.round(count)));
    const own = new Set<number>(chance() < (bar ? 0.6 : 0.9) ? [0] : [1]);
    for (let guard = 0; own.size < want && guard < 60; guard++) {
      const x = drawn(
        places
          // the second bar comes to rest
          .filter((p) => !own.has(p) && (!bar || p < metre - 1))
          .map((p) => {
            const beside = own.has(p - 0.5) || own.has(p + 0.5);
            if (p % 1) return [p, (off / (1 - off)) * (own.has(p - 0.5) ? 1.6 : 0.5)] as const;
            return [p, p === metre / 2 ? 1.5 : beside ? 0.9 : 1.2] as const;
          }),
        chance,
      );
      own.add(x);
    }
    for (const x of own) taken.add(bar * metre + x);
  });
  const at = [...taken].sort((a, b) => a - b);
  return at.map((a, i) => ({
    at: a,
    beats: Math.min(metre, (at[i + 1] ?? 2 * metre) - a),
  }));
}

/** The tune over a plan: `centre` is the note it moves around, `leap` how wide it may go (in steps of the scale). */
export function sungOver(
  plan: Plan,
  h: Common & { off: number },
  metre: number,
  o: { centre: number; leap: number; busy: number },
  chance: Chance,
): Note[] {
  const { chords, key } = plan;
  const scale = scaleOf(key);
  const heard = h.steps.reduce((a, b) => a + b, 0) || 1;
  const step = USUAL.map((u, i) => 0.55 * u + (0.45 * (h.steps[i] as number)) / heard);
  const wide = Math.max(5, Math.round(o.leap * 1.9));
  const chordAt = (beat: number) =>
    chords[Math.min(chords.length - 1, Math.max(0, Math.floor(beat / metre + 1e-6)))] as Harmony;
  /** The chord most of a note sounds over; one that is held into the next bar leans on what follows. */
  const under = (from: number, x: Slot) => chordAt(from + x.at + x.beats * 0.45);
  const fits = (note: number, c: Harmony) => c.tones.includes(mod(note));
  /** Notes one can sing there: the scale, but where the chord has another kind of one, the chord's. */
  const ladder = (c: Harmony) => {
    const out = new Set<number>();
    for (const t of c.tones) {
      if (scale.includes(t)) continue;
      const raised = t === c.tones[1] && mod(t - (c.tones[0] as number)) === 4;
      out.add(mod(raised ? t - 1 : t + 1));
      // from the raised seventh nobody sings down to the lowered sixth
      out.add(mod(t - 3)).add(mod(t + 3));
    }
    const l: number[] = [];
    for (let n = o.centre - 12; n <= o.centre + 12; n++) {
      const k = mod(n);
      if (c.tones.includes(k) || (scale.includes(k) && !out.has(k))) l.push(n);
    }
    return l;
  };
  /** One note after the others. `rest`: how much it has to belong to the chord. */
  const next = (before: readonly number[], c: Harmony, rest: Weight, aim: number): number => {
    const last = before[before.length - 1];
    const lead = before[before.length - 2];
    const came = last === undefined || lead === undefined ? 0 : last - lead;
    const loose = last !== undefined && !fits(last, c);
    return drawn(
      ladder(c).map((n) => {
        const by = last === undefined ? 0 : n - last;
        if (Math.abs(by) > Math.min(12, wide)) return [n, 0] as const;
        let w = last === undefined ? 1 : (step[Math.abs(by)] as number);
        if (!fits(n, c)) w *= [0.6, 0.22, 0.07, 0.01][rest] as number;
        // from a leap it turns back, and a note beside the chord goes on by a step
        if (Math.abs(came) >= 5 && by) w *= Math.sign(by) === -Math.sign(came) ? 2.2 : 0.25;
        if (loose) w *= by && Math.abs(by) <= 2 ? 1.6 : 0.12;
        if (!by && !came && before.length > 1) w *= 0.25;
        return [n, w * Math.exp(-(((n - aim) / 4.5) ** 2) / 2)] as const;
      }),
      chance,
    );
  };
  /** 3: it stays; 2: the bar begins with it; 1: on a beat; 0: in passing. */
  type Weight = 0 | 1 | 2 | 3;
  const weight = (x: Slot): Weight =>
    x.beats >= 1.5 ? 3 : Math.abs(x.at % metre) < 0.05 ? 2 : x.at % 1 ? 0 : 1;
  type Idea = { slots: Slot[]; notes: number[] };
  const idea = (from: number, turn: number): Idea => {
    const slots = rhythm(h.off, metre, o.busy, chance);
    const notes: number[] = [];
    // some begin before the bar does
    if (slots[0]?.at === 0 && chance() < 0.4) {
      const early = chance() < 0.5 ? [-1] : chance() < 0.5 ? [-0.5] : [-1, -0.5];
      slots.unshift(...early.map((at, i) => ({ at, beats: (early[i + 1] ?? 0) - at })));
    }
    for (const x of slots) {
      // up to the middle and down again
      const arch = Math.sin((x.at / (2 * metre)) * Math.PI) * 4 * turn;
      notes.push(next(notes, under(from, x), weight(x), o.centre + arch));
    }
    return { slots, notes };
  };
  /** The same idea over other chords: moved along the scale to where most of it fits, and the notes that carry it are put right. */
  const again = (i: Idea, from: number, lift: number): Idea => {
    const along = (note: number, by: number, l: readonly number[]) => {
      let at = 0;
      l.forEach((n, k) => {
        if (Math.abs(n - note) < Math.abs((l[at] as number) - note)) at = k;
      });
      return l[Math.min(l.length - 1, Math.max(0, at + by))] as number;
    };
    let best = i.notes;
    let most = -Infinity;
    for (let by = -3; by <= 3; by++) {
      const moved = i.slots.map((x, k) => along(i.notes[k] as number, by, ladder(under(from, x))));
      const good =
        moved.reduce(
          (s, n, k) =>
            s + (fits(n, under(from, i.slots[k] as Slot)) ? weight(i.slots[k] as Slot) : 0),
          0,
        ) -
        Math.abs(by - lift) * 0.8;
      if (good > most) [most, best] = [good, moved];
    }
    const notes = best.map((n, k) => {
      const x = i.slots[k] as Slot;
      const c = under(from, x);
      if (weight(x) < 2 || fits(n, c)) return n;
      // one that leans on the next note may stay beside the chord
      const after = best[k + 1];
      if (weight(x) < 3 && after !== undefined && after !== n && Math.abs(after - n) <= 2) return n;
      return ladder(c)
        .filter((m) => fits(m, c))
        .reduce((a, m) => (Math.abs(m - n) < Math.abs(a - n) ? m : a));
    });
    return { slots: i.slots, notes };
  };

  /** The same once more, with a note between two that lie apart, or a long one that moves. */
  const varied = (i: Idea, from: number): Idea => {
    const slots: Slot[] = [];
    const notes: number[] = [];
    i.slots.forEach((x, k) => {
      const n = i.notes[k] as number;
      const after = i.notes[k + 1];
      const l = ladder(under(from, x));
      const between =
        after === undefined
          ? []
          : Math.abs(after - n) > 2
            ? l.filter((m) => (m - n) * (m - after) < 0)
            : l.filter((m) => m !== n && m !== after && Math.abs(m - n) <= 2);
      if (x.beats < 1 || !between.length || chance() > 0.55) {
        slots.push(x);
        notes.push(n);
        return;
      }
      const small = x.beats >= 2 ? 1 : x.beats / 2;
      slots.push(
        { at: x.at, beats: x.beats - small },
        { at: x.at + x.beats - small, beats: small },
      );
      notes.push(n, between[Math.floor(chance() * between.length)] as number);
    });
    return { slots, notes };
  };

  const out: Note[] = [];
  const put = (i: Idea, from: number, loud: number) =>
    i.slots.forEach((x, k) =>
      out.push({
        at: from + x.at,
        beats: Math.max(0.25, x.beats * (x.beats > 1 ? 0.96 : 0.92)),
        note: i.notes[k] as number,
        loud: Math.min(
          1,
          loud + (x.at % metre < 0.05 ? 0.12 : x.at % 1 ? -0.06 : 0) + chance() * 0.06,
        ),
      }),
    );
  /** Two bars that end a line: a few notes that lead to one that stays. */
  const ending = (i: Idea, from: number, closes: boolean): Idea => {
    const slots: Slot[] = [];
    const lead = i.slots.filter((x) => x.at < metre);
    for (const x of lead) slots.push({ at: x.at, beats: Math.min(x.beats, metre - x.at) });
    slots.push({ at: metre, beats: closes ? metre * 0.95 : metre * 0.7 });
    const last = chordAt(from + metre);
    const goal = ladder(last)
      .filter((n) => fits(n, last) && (!closes || mod(n) === key.root))
      .reduce((a, n) => (Math.abs(n - o.centre + 1) < Math.abs(a - o.centre + 1) ? n : a));
    const notes: number[] = [];
    lead.forEach((x, k) => {
      const left = lead.length - k;
      // it comes closer the nearer the end is, and reaches it from beside
      const aim = goal + (chance() < 0.7 ? 1 : -1) * Math.min(6, left * 1.8);
      const c = under(from, x);
      if (left > 1) notes.push(next(notes, c, weight(x), aim));
      else {
        const near = ladder(c).filter((n) => n !== goal && Math.abs(n - goal) <= 4);
        const before = notes[notes.length - 1] ?? goal;
        notes.push(
          drawn(
            (near.length ? near : [goal]).map((n) => [
              n,
              (Math.abs(n - goal) <= 2 ? 3 : 1) *
                (fits(n, c) ? (weight(x) === 3 ? 12 : 2) : 1) *
                Math.exp(-Math.abs(n - before) / 4),
            ]),
            chance,
          ),
        );
      }
    });
    return { slots, notes: [...notes, goal] };
  };

  const ideas = new Map<string, Idea>();
  const times = new Map<string, number>();
  const bar = metre;
  plan.lines.forEach((line) => {
    if (!line.idea) return;
    const from = line.from * metre;
    const said = ideas.get(line.idea);
    // the other idea lies a little higher, and begins where the first one does not
    const one = said ?? idea(from, line.idea === "a" ? 1 : 1.5);
    ideas.set(line.idea, one);
    const loud = line.idea === "a" ? 0.6 : 0.66;
    const round = times.get(line.idea) ?? 0;
    times.set(line.idea, round + 1);
    // the oftener it has been heard, the more of it is varied
    const told = (i: Idea, at: number, late: number) => (round > late ? varied(i, at) : i);
    put(told(said ? again(one, from, 0) : one, from, 1), from, loud);
    const second = from + 2 * bar;
    put(told(again(one, second, line.idea === "a" ? 0 : 1), second, 0), second, loud + 0.03);
    // what was said is taken further, or the first idea looks into the other
    const third =
      line.idea === "a"
        ? again(one, from + 4 * bar, 2)
        : again(ideas.get("a") ?? one, from + 4 * bar, 1);
    put(third, from + 4 * bar, loud + 0.08);
    put(ending(one, from + 6 * bar, line.closes), from + 6 * bar, loud);
  });
  // one voice: a note ends where the next begins
  out.sort((x, y) => x.at - y.at);
  out.forEach((n, i) => {
    const after = out[i + 1];
    if (after) n.beats = Math.min(n.beats, Math.max(0.1, after.at - n.at));
  });
  return out;
}
