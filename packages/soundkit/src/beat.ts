/**
 * Drums over a piece: named grooves, a bass in the piece's own key, and a loop
 * a person plays in on any keys they have.
 *
 * Every sound is drawn here (kit.ts), from sines and noise: no samples, so there
 * is nothing to download and nobody else's right in it. The arithmetic (when a
 * step falls, which step a hand meant, what tempo fits) is apart from the
 * sound, and tested; the audio clock runs the loop, not a timer, so it holds
 * its time while the page is busy or hidden.
 */
import type { Leader } from "./deck.js";
import { parseKey } from "./keys.js";
import { seeded } from "./order.js";
import type { Track } from "./catalogue.js";
import { drumSounds } from "./kit.js";
import { driveCurve } from "./mixer.js";
import type { Kit } from "./project.js";
import type { Cue } from "./under.js";

export const DRUMS = ["kick", "snare", "clap", "hat", "open", "tom", "rim", "ride"] as const;
export type Drum = (typeof DRUMS)[number];

/** Two bars of sixteenths. */
export const STEPS = 32;

export type Groove = {
  /** Its own tempo, for a piece without one. */
  bpm: number;
  /** The tempos it still sounds like itself at. */
  range: readonly [number, number];
  /** 0.5 = straight; 0.66 = every second sixteenth as late as in a shuffle. */
  swing: number;
  /** `x` full, `o` softer, `-` a ghost, `.` nothing. One bar repeats. */
  drums: Partial<Record<Drum, string>>;
  /** `0` the key's root, `5` the fifth, `8` the octave, `_` held, `.` nothing. Root and fifth fit major and minor alike. */
  bass: string;
  /** How far the music makes room for each kick, 0–1. */
  duck: number;
};

export const GROOVES: Record<string, Groove> = {
  "drum and bass": {
    bpm: 174,
    range: [160, 184],
    swing: 0.5,
    drums: {
      kick: "x.........x.....x.........x..-..",
      snare: "....x..-.-..x..-....x..-.-..x.-.",
      hat: "x.o.x.o.x.o.x.o.",
      ride: "................o...o...o...o...",
    },
    bass: "0_____..0_..5___0_____..8_..5_0_",
    duck: 0.35,
  },
  jungle: {
    bpm: 165,
    range: [150, 175],
    swing: 0.52,
    drums: {
      kick: "x.x.......xx....x.x.......x.....",
      snare: "....x..o.o..x..o....x..o.o....x.",
      hat: "x.x.x.x.x.x.x.x.",
      open: "..........................x.....",
    },
    bass: "0___....0_0_....5___....8_____..",
    duck: 0.3,
  },
  breakbeat: {
    bpm: 130,
    range: [112, 145],
    swing: 0.54,
    drums: {
      kick: "x.......x.x.....x..x....x.x.....",
      snare: "....x..-....x.......x..-.-..x...",
      hat: "x.o.x.o.x.o.x.o.",
    },
    bass: "0_..0_....5_....0_..0_....8_5_..",
    duck: 0.3,
  },
  house: {
    bpm: 122,
    range: [112, 130],
    swing: 0.54,
    drums: {
      kick: "x...x...x...x...",
      clap: "....x.......x...",
      open: "..x...x...x...x.",
      hat: "o-.-o-.-o-.-o-.-",
    },
    bass: "..0_..0_..0_..5_..0_..0_..8_..5_",
    duck: 0.55,
  },
  techno: {
    bpm: 132,
    range: [124, 146],
    swing: 0.5,
    drums: {
      kick: "x...x...x...x...",
      hat: "..x...x...x...x.",
      rim: "...o..o....o..o.",
      clap: "............................x...",
    },
    bass: ".000.000.000.000",
    duck: 0.6,
  },
  "hip hop": {
    bpm: 88,
    range: [78, 102],
    swing: 0.6,
    drums: {
      kick: "x......x..x.....x.....x...x..x..",
      snare: "....x.......x...",
      hat: "x.o.x.o.x.o.x.o.",
    },
    bass: "0_____.0..5_....0_____0...8_.5..",
    duck: 0.25,
  },
  "trip hop": {
    bpm: 76,
    range: [62, 90],
    swing: 0.58,
    drums: {
      kick: "x.....-...x.....x..x......x.....",
      snare: "....x..-....x.......x.......x..-",
      hat: "o-o-o-o-o-o-o-o-",
      rim: "..............o.",
    },
    bass: "0_______..0_5___0_______........",
    duck: 0.2,
  },
  dub: {
    bpm: 72,
    range: [60, 84],
    swing: 0.58,
    drums: {
      kick: "........x...............x.....o.",
      rim: "........x...............x.......",
      hat: "o.-.o.-.o.-.o.-.",
    },
    bass: "0_..0_..5___....0_..0_..8_5_0___",
    duck: 0.15,
  },
  heartbeat: {
    bpm: 60,
    range: [48, 72],
    swing: 0.5,
    drums: { kick: "x..o............", hat: "........-......." },
    bass: "0_______________________________",
    duck: 0.2,
  },
  downtempo: {
    bpm: 86,
    range: [70, 100],
    swing: 0.56,
    drums: {
      kick: "x......-x.o.....x.....o.x.o...-.",
      snare: "....x..-....x.......x..-.-..x...",
      hat: "x.o.x.oox.o.x.o.",
      open: "..............................o.",
    },
    bass: "0_______....5_8_0_______..8_5___",
    duck: 0.35,
  },
  "two step": {
    bpm: 132,
    range: [122, 140],
    swing: 0.6,
    drums: {
      kick: "x.........x.....x......-..x.....",
      snare: "....x..-....x..-....x.......x.-.",
      rim: ".......o......-..-.....o.o......",
      hat: "..o...o...o.-.o.",
    },
    bass: "0_________..5___0_______..8_....",
    duck: 0.45,
  },
  // counted in halves: a sixteenth here is a player's eighth, and every second one comes late
  jazz: {
    bpm: 66,
    range: [46, 90],
    swing: 0.64,
    drums: {
      ride: "x.xox.xox.xox.xo",
      hat: "..o...o...o...o.",
      kick: "-...-...-...-...",
      snare: ".......-.....-..",
      rim: "..............................-.",
    },
    bass: "0.5.8.5.0.5.8.5.",
    duck: 0,
  },
  // half as fast as it counts: the snare falls once a bar, and the bass has the room
  dubstep: {
    bpm: 140,
    range: [130, 150],
    swing: 0.54,
    drums: {
      kick: "x.....x.....-...x..x......x.....",
      snare: "........x...............x.....-.",
      hat: "x..o..x..o..x.o.x..o..x..o..xooo",
      rim: ".....-........o......-..o.......",
    },
    bass: "0_______0__0__5_0_____8___5___0_",
    duck: 0.45,
  },
  electro: {
    bpm: 108,
    range: [84, 130],
    swing: 0.5,
    drums: {
      kick: "x.....x...x.....x..x..x...x.....",
      snare: "....x.......x.......x.......x..-",
      hat: "x.xox.x.x.xox.xo",
      open: "..............o.",
    },
    bass: "0_0_..0_8_0_..5_0_0_..0_8_5_..0_",
    duck: 0.3,
  },
};

/** So much of the drums is only what ticks. */
export const TICKS = 0.3;
/** What a hand on the wheel makes of what is planned: in the middle nothing, down to only what ticks, up to all of it all the time. */
export const fuller = (planned: number, much: number): number =>
  much > 0.5
    ? planned + (1 - planned) * (2 * much - 1)
    : planned && Math.max(Math.min(planned, TICKS), planned * 2 * much);
/** From how much on each drum plays (`Cue.full`): first what ticks, then the kick, then what answers it. */
const JOINS: Record<Drum, number> = {
  hat: 0.1,
  ride: 0.1,
  rim: 0.25,
  kick: 0.4,
  snare: 0.6,
  clap: 0.6,
  tom: 0.85,
  open: 0.85,
};
/** Does a strike so loud sound when so much of the drums plays? Ghosts and other small things come last. */
export const joins = (d: Drum, loud: number, full: number): boolean =>
  full >= JOINS[d] + (loud < 0.5 && d !== "hat" ? 0.2 : 0);

const LOUD: Record<string, number> = { x: 1, o: 0.6, "-": 0.28 };

/** How loud a drum of the groove is at a step, 0–1. */
export function grooveHit(g: Groove, drum: Drum, step: number): number {
  const line = g.drums[drum];
  return line ? (LOUD[line[step % line.length] as string] ?? 0) : 0;
}

/** The bass note that begins at a step: semitones over the root, and how many steps it is held. */
export function grooveBass(g: Groove, step: number): { semitones: number; steps: number } | null {
  const at = (i: number) => g.bass[i % g.bass.length] as string;
  const semitones = { "0": 0, "5": 7, "8": 12 }[at(step)];
  if (semitones === undefined) return null;
  let steps = 1;
  while (steps < STEPS && at(step + steps) === "_") steps++;
  return { semitones, steps };
}

const threes = new WeakMap<Groove, Groove>();
/**
 * A groove for a waltz: the second beat of each bar is left out, so the kick
 * keeps the one and the snare falls on the last. Under a piece in three, one in
 * four has its bars somewhere else every time.
 */
export function inThree(g: Groove): Groove {
  let out = threes.get(g);
  if (!out) {
    const cut = (line: string) => [...line].filter((_, i) => i % 16 < 4 || i % 16 > 7).join("");
    const drums = Object.entries(g.drums).map(([d, line]) => [d, cut(line)]);
    threes.set(g, (out = { ...g, drums: Object.fromEntries(drums), bass: cut(g.bass) }));
  }
  return out;
}

/** Seconds from the start of the loop to a step. */
export function stepAt(step: number, bpm: number, swing = 0.5): number {
  const sixteenth = 15 / bpm;
  return step * sixteenth + (step % 2 ? (swing - 0.5) * 2 * sixteenth : 0);
}

/** The step a hand meant that struck `seconds` into the loop. */
export function nearestStep(seconds: number, bpm: number, swing = 0.5, steps = STEPS): number {
  const about = Math.floor(seconds / (15 / bpm));
  let best = about;
  for (const s of [about - 1, about + 1, about + 2])
    if (Math.abs(stepAt(s, bpm, swing) - seconds) < Math.abs(stepAt(best, bpm, swing) - seconds))
      best = s;
  return ((best % steps) + steps) % steps;
}

/** A piece that is drawn along by the drums is made so much faster or slower for them at most. */
export const GIVES = 0.12;

/**
 * The tempo a groove takes over a piece. When the piece has a measured beat
 * that the groove can keep (or keep at half or double speed), that; else the
 * groove's own. `follows` says which. `give`: so much faster or slower the piece
 * may be made for it, where it is the piece that follows the drums (`GIVES`).
 */
export function tempoFor(
  groove: Groove,
  piece?: number,
  give = 0,
): { bpm: number; follows: boolean } {
  let best: { bpm: number; off: number } | null = null;
  for (const k of [1, 2, 0.5]) {
    const own = (piece ?? 0) * k;
    const bpm = Math.min(groove.range[1], Math.max(groove.range[0], own));
    const off = own > 0 ? Math.abs(bpm / own - 1) : Infinity;
    if (off <= give && off < (best?.off ?? Infinity)) best = { bpm, off };
  }
  return best ? { bpm: best.bpm, follows: true } : { bpm: groove.bpm, follows: false };
}

/** How fast a piece goes and how far it can give way: a machine not at all, somebody who plays a little. */
const paceOf = (t: Track | null): [number | undefined, number] =>
  t?.sound?.bpm ? [t.sound.bpm, 0] : [t?.sound?.tempo, GIVES];

/** A groove for a piece when nobody named one: the first that can keep its beat, else a slow one for a still piece and a quicker one for a lively one. */
export function grooveFor(t: Track | null): string {
  const [beat, give] = paceOf(t);
  // under somebody who plays goes what leaves room; a machine's record stands a full set of drums
  const names = give
    ? ["trip hop", "downtempo", "heartbeat", "electro", "house", "breakbeat"]
    : ["trip hop", "hip hop", "house", "drum and bass", "breakbeat", "electro"];
  const keeps = (most: number) =>
    beat ? names.find((n) => tempoFor(GROOVES[n] as Groove, beat, most).follows) : undefined;
  // one that beats as fast as it does, before one that beats half as often: house under house
  const same = names.find((n) => tempoFor(GROOVES[n] as Groove, beat, 0).bpm === beat);
  return (
    (!give && beat ? same : undefined) ??
    keeps(0) ??
    keeps(give) ??
    ((t?.sound?.motion ?? 0) > 0.6 ? "breakbeat" : "trip hop")
  );
}

/**
 * Another groove for the same piece than the one it has: the next that can keep
 * its beat, round and round; of all of them where it has none, or where hardly
 * any can. The one that suits it best where it has none yet.
 */
export function anotherGroove(now: string | null, t: Track | null): string {
  const best = grooveFor(t);
  if (!now) return best;
  const [bpm, give] = paceOf(t);
  const all = Object.keys(GROOVES);
  const fits = bpm ? all.filter((g) => tempoFor(GROOVES[g] as Groove, bpm, give).follows) : [];
  const list = fits.length > 2 ? fits : all;
  return list[(list.indexOf(now) + 1) % list.length] ?? best;
}

/** Tempo from taps: the middle gap of the last few. Null until there are enough, or when they are not a beat. */
export function tapTempo(times: readonly number[]): number | null {
  const last = times.slice(-8);
  const gaps = last
    .slice(1)
    .map((t, i) => t - (last[i] as number))
    .sort((a, b) => a - b);
  if (gaps.length < 3) return null;
  const gap = gaps[Math.floor(gaps.length / 2)] as number;
  const bpm = 60 / gap;
  return bpm >= 40 && bpm <= 220 ? Math.round(bpm * 2) / 2 : null;
}

/** Beside a piece evened to -20 LUFS, as loud as it: every groove is evened to that at this level. */
export const BEAT_LEVEL = 0.45;
/** What evens each groove on its kit, in dB: drums and bass as they leave the page, out of both
 * loudspeakers, K-weighted. */
export const EVEN: Record<string, number> = {
  "drum and bass": -3.4,
  jungle: -4.6,
  breakbeat: -2.9,
  house: -3.3,
  techno: -3.6,
  "hip hop": -2.5,
  "trip hop": -2.4,
  dub: -1.3,
  heartbeat: -2.5,
  downtempo: -3.3,
  "two step": -2.4,
  jazz: -0.7,
  dubstep: -4.3,
  electro: -3.4,
};
/** How much a groove is turned to be as loud as the others; one that is not known, or only by hand, as most of them. */
export const evenGroove = (name: string | null): number =>
  10 ** (((name === null ? undefined : EVEN[name]) ?? -3) / 20);

export type BeatOptions = {
  ctx: BaseAudioContext;
  to: AudioNode;
  /** A gain the music passes through: it dips under each kick. */
  duck?: AudioParam;
  /** Seconds to plan ahead. A hidden page gets its timers once a second, so it needs more. */
  ahead?: () => number;
  every?: (fn: () => void) => () => void;
};

export type BeatEvent = "change" | "step";

/**
 * The drums keep time by themselves, so a deck can be synced to them (deck.ts):
 * a recording of somebody who plays is then drawn along their beat.
 */
export type Beat = Leader & {
  playing(): boolean;
  groove(): string | null;
  bpm(): number;
  bass(): boolean;
  level(): number;
  recording(): boolean;
  /** Beats to a bar: 4, or 3 under a waltz (`inThree`). The loop is two bars long. */
  metre(): 3 | 4;
  setMetre(beats: 3 | 4): void;
  /** The step sounding now, -1 when still. */
  step(): number;
  /** What the hand has played in, per drum: loudness at each step. */
  mine(): Partial<Record<Drum, readonly number[]>>;
  hasMine(): boolean;
  /** A groove by name, or null for only what the hand plays. `piece`: the beats a minute of what plays, if it has a beat; `give` as in `tempoFor`. */
  setGroove(name: string | null, piece?: number, give?: number): void;
  setBpm(v: number): void;
  setBass(on: boolean): void;
  /** The bass keeps to this key. `shift`: semitones the piece is moved by its speed. */
  setKey(name: string | null, shift?: number): void;
  setLevel(v: number): void;
  /** What tells them, step by step, how many play, how loud, and where the bass stands (`planUnder`). Null: all of them, always alike. */
  setGuide(guide: ((when: number) => Cue | null) | null): void;
  /** 0 to 1: how many of them play. 0.5 is as the guide has it, 0 only what ticks, 1 all of them all the time. */
  full(): number;
  setFull(v: number): void;
  /** 0 to 1: a small room around them, and overdrive. */
  room(): number;
  setRoom(v: number): void;
  dirt(): number;
  setDirt(v: number): void;
  /** Beats counted in threes: nothing sounds between them. */
  setThirds(on: boolean): void;
  /** How far the music steps back at every kick, 0 to 1: sidechain, or pumping. 0: as far as the groove has it. Needs `duck`. */
  pump(): number;
  setPump(v: number): void;
  /** `at`: the moment of the clock its first beat falls on. At once when left out. */
  start(at?: number): void;
  stop(): void;
  /**
   * Fall in with something else that plays: a bar of it begins at this moment of
   * the clock. Call it now and then; a small difference is made up over a few
   * calls, so that nobody hears it, a large one at once.
   */
  align(at: number): void;
  /** Begin the loop again now: "the one is here". */
  restart(): void;
  /** Sound a drum now; while recording, also keep it in the loop. */
  hit(drum: Drum, loud?: number): void;
  record(on: boolean): void;
  /** Take back the last drum played in. */
  undo(): void;
  clear(): void;
  subscribe(fn: (e: BeatEvent) => void): () => void;
};

export function createBeat(o: BeatOptions): Beat {
  const { ctx } = o;
  const out = ctx.createGain();
  let level = BEAT_LEVEL;
  let pump = 0;
  out.gain.value = level;
  out.connect(o.to);
  const even = ctx.createGain();
  even.gain.value = evenGroove(null);
  even.connect(out);
  const kit = drumKit(ctx, even);
  let guide: ((when: number) => Cue | null) | null = null;
  let much = 0.5;
  let thirds = false;
  let stood: number | null = null; // where the bass stood two beats ago
  const amounts = { room: 0, dirt: 0 };
  let send: GainNode | undefined;
  let rough: WaveShaperNode | undefined;
  const ahead =
    o.ahead ??
    (() => ((globalThis as { document?: { hidden?: boolean } }).document?.hidden ? 1.5 : 0.12));
  const every =
    o.every ??
    ((fn) => {
      const id = setInterval(fn, 25);
      return () => clearInterval(id);
    });

  let name: string | null = null;
  let bpm = 90;
  let swing = 0.5;
  let bass = true;
  let root = 9; // A, until a key is known
  let shift = 0;
  let running: (() => void) | null = null;
  let recording = false;
  let origin = 0; // when step 0 of the present round falls
  let next = 0; // the step to plan next, 0 to the end of the loop
  let metre: 3 | 4 = 4;
  const long = () => 8 * metre; // steps in the loop
  let mine: Partial<Record<Drum, number[]>> = {};
  const past: [Drum, number, number][] = []; // drum, step, what was there before
  const skip = new Set<string>(); // just struck by hand, a moment early: not to sound twice
  const listeners = new Set<(e: BeatEvent) => void>();
  const emit = (e: BeatEvent) => listeners.forEach((fn) => fn(e));

  function sound(step: number, when: number) {
    const own = name ? (GROOVES[name] as Groove) : null;
    const g = own && metre === 3 ? inThree(own) : own;
    const cue = guide?.(when) ?? null;
    const full = fuller(cue?.full ?? 1, much);
    const loud = cue?.loud ?? 1;
    const between = thirds && step % 4 !== 0;
    const lead = !!cue?.fill && !between && g;
    for (const d of DRUMS) {
      const byHand = skip.delete(`${d}${step}`) ? 0 : (mine[d]?.[step] ?? 0);
      const hit = g && !between ? grooveHit(g, d, step) : 0;
      // the last beat before more of them come in: the snare runs towards it
      const run = lead && d === "snare" ? 0.35 + 0.15 * (step % 4) : 0;
      const v = Math.max(joins(d, hit, full) ? hit : 0, run, byHand) * loud;
      if (!v) continue;
      kit.strike(d, when, v);
      if (d === "kick" && (g || pump)) dip(when, Math.max(pump, g?.duck ?? 0) * Math.min(1, v));
    }
    if (g && bass) low(g, step, when, cue, loud);
  }
  /** The bass. Where a guide says on what note it stands, a long note moves with the chord every two beats. */
  function low(g: Groove, step: number, when: number, cue: Cue | null, loud: number) {
    if (!cue) {
      const note = grooveBass(g, step);
      if (note) kit.bass(root + note.semitones, when, (note.steps * 15) / bpm);
      return;
    }
    if (cue.root === null) return void (stood = null);
    let from = step;
    while (from > 0 && step - from < STEPS && g.bass[from % g.bass.length] === "_") from--;
    const note = grooveBass(g, from);
    const half = step % 8 === 0;
    if (!note || from + note.steps <= step) return;
    if (from !== step && !(half && stood !== cue.root)) return;
    stood = cue.root;
    // until the chord may change next
    let end = Math.min(from + note.steps, step + 8 - (step % 8));
    for (; end < from + note.steps; end += 8)
      if (guide?.(when + ((end - step) * 15) / bpm)?.root !== cue.root) break;
    const long = Math.min(end, from + note.steps) - step;
    kit.bass(cue.root + shift + note.semitones, when, (long * 15) / bpm, loud);
  }
  function dip(when: number, depth: number) {
    if (!o.duck || !depth) return;
    o.duck.setTargetAtTime(1 - depth, when, 0.005);
    // where it pumps, it is back just before the next one
    o.duck.setTargetAtTime(1, when + 0.04, pump ? Math.min(0.22, 18 / bpm) : 0.07);
  }
  function plan() {
    const until = ctx.currentTime + ahead();
    // after a long sleep (a closed lid), go on from now instead of playing what was missed in one burst
    if (origin + stepAt(next, bpm, swing) < ctx.currentTime - 0.5) begin(ctx.currentTime + 0.05);
    for (;;) {
      const when = origin + stepAt(next, bpm, swing);
      if (when > until) break;
      sound(next, Math.max(when, ctx.currentTime));
      next++;
      if (next === long()) {
        origin += stepAt(long(), bpm);
        next = 0;
      }
    }
    emit("step");
  }
  function begin(when: number) {
    origin = when;
    next = 0;
    skip.clear();
  }
  /** Seconds into the present round, as heard: what is planned now is heard a little later. */
  function heard(): number {
    const c = ctx as BaseAudioContext & { outputLatency?: number };
    return ctx.currentTime - (c.outputLatency ?? 0) - origin;
  }
  const round = () => stepAt(long(), bpm);

  return {
    grid: () => ({ beats: [], downs: [0, metre], bpm, steady: 1 }),
    positionAt: (time) => time - origin,
    state: () => ({ loaded: true, playing: !!running, bpm, loop: null }),
    playing: () => !!running,
    groove: () => name,
    bpm: () => bpm,
    bass: () => bass,
    level: () => level,
    recording: () => recording,
    metre: () => metre,
    setMetre(n) {
      if (n === metre) return;
      metre = n;
      // a bar begins on the next beat that is not planned yet
      if (running) begin(origin + stepAt(4 * Math.ceil(next / 4), bpm));
      emit("change");
    },
    step: () => {
      if (!running) return -1;
      const s = ((heard() % round()) + round()) % round();
      return Math.min(long() - 1, Math.floor(s / (15 / bpm)));
    },
    mine: () => mine,
    hasMine: () => Object.values(mine).some((l) => l?.some(Boolean)),
    setGroove(n, piece, give) {
      if (n !== null && !GROOVES[n]) throw new Error(`no groove called ${n}`);
      name = n;
      kit.use(kitFor(n));
      even.gain.setTargetAtTime(evenGroove(n), ctx.currentTime, 0.02);
      if (n) {
        const g = GROOVES[n] as Groove;
        swing = g.swing;
        this.setBpm(tempoFor(g, piece, give).bpm);
      } else emit("change");
    },
    setBpm(v) {
      const to = Math.min(220, Math.max(40, v));
      // the step to come keeps its moment, so a new tempo never stumbles
      const when = origin + stepAt(next, bpm, swing);
      bpm = to;
      origin = when - stepAt(next, bpm, swing);
      emit("change");
    },
    setBass(on) {
      bass = on;
      emit("change");
    },
    setKey(k, by = 0) {
      shift = by;
      root = ((k ? parseKey(k)?.tonic : undefined) ?? 9) + shift;
    },
    setGuide(fn) {
      guide = fn;
      stood = null;
    },
    setThirds(on) {
      thirds = on;
    },
    full: () => much,
    setFull(v) {
      much = Math.min(1, Math.max(0, v));
      emit("change");
    },
    room: () => amounts.room,
    setRoom(v) {
      amounts.room = Math.min(1, Math.max(0, v));
      if (!send && amounts.room) send = smallRoom(ctx, even, out);
      send?.gain.setTargetAtTime(0.9 * amounts.room, ctx.currentTime, 0.02);
      emit("change");
    },
    dirt: () => amounts.dirt,
    setDirt(v) {
      amounts.dirt = Math.min(1, Math.max(0, v));
      if (!rough && amounts.dirt) {
        rough = ctx.createWaveShaper();
        rough.oversample = "2x";
        even.disconnect(out);
        even.connect(rough).connect(out);
      }
      if (rough) rough.curve = amounts.dirt ? driveCurve(amounts.dirt * 0.5) : null;
      emit("change");
    },
    pump: () => pump,
    setPump(v) {
      pump = Math.min(1, Math.max(0, v));
      emit("change");
    },
    setLevel(v) {
      level = Math.min(1, Math.max(0, v));
      out.gain.setTargetAtTime(level, ctx.currentTime, 0.02);
      emit("change");
    },
    start(at) {
      if (running) return;
      begin(Math.max(at ?? 0, ctx.currentTime + 0.05));
      running = every(plan);
      plan();
      emit("change");
    },
    stop() {
      running?.();
      running = null;
      recording = false;
      emit("change");
    },
    align(at) {
      if (!running) return;
      const bar = stepAt(4 * metre, bpm);
      let off = (((at - origin) % bar) + bar) % bar;
      if (off > bar / 2) off -= bar;
      if (Math.abs(off) < 0.002) return;
      const by = Math.abs(off) > 0.06 ? off : off * 0.4;
      origin += by;
      if (Math.abs(off) <= 0.06) return;
      // a leap: go on from the first step that is still to come
      while (origin > ctx.currentTime) origin -= round();
      next = 0;
      while (origin + stepAt(next, bpm, swing) < ctx.currentTime + 0.02) next++;
      if (next >= long()) {
        next -= long();
        origin += round();
      }
      skip.clear();
    },
    restart() {
      begin(ctx.currentTime);
      if (running) plan();
    },
    hit(drum, loud = 1) {
      kit.strike(drum, ctx.currentTime, loud);
      if (!recording) return;
      if (!running) this.start();
      const into = heard();
      const s = nearestStep(into, bpm, swing, long());
      const line = (mine[drum] ??= new Array<number>(STEPS).fill(0));
      past.push([drum, s, line[s] as number]);
      line[s] = loud;
      // the step it was meant for is still to come: it has just been heard, so not again this round
      const near = stepAt(s, bpm, swing);
      const falls = near + Math.round((into - near) / round()) * round();
      if (running && falls >= stepAt(next, bpm, swing) - 0.001) skip.add(`${drum}${s}`);
      emit("change");
    },
    record(on) {
      recording = on;
      if (on) this.start();
      emit("change");
    },
    undo() {
      const last = past.pop();
      if (!last) return;
      (mine[last[0]] as number[])[last[1]] = last[2];
      emit("change");
    },
    clear() {
      mine = {};
      past.length = 0;
      emit("change");
    },
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
}

/** A room of half a second beside the drums; gives how much of them goes into it. */
function smallRoom(ctx: BaseAudioContext, from: AudioNode, to: AudioNode): GainNode {
  const send = ctx.createGain();
  const room = ctx.createConvolver();
  const n = Math.ceil(ctx.sampleRate * 0.5);
  const b = ctx.createBuffer(2, n, ctx.sampleRate);
  for (const c of [0, 1]) {
    const d = b.getChannelData(c);
    let soft = 0; // walls take the high notes first
    for (let i = 0; i < n; i++) {
      soft += (seeded(i * 2 + c + 1) * 2 - 1 - soft) * (0.75 - (0.6 * i) / n);
      d[i] = soft * Math.exp((-6 * i) / n);
    }
  }
  room.buffer = b;
  send.gain.value = 0;
  from.connect(send).connect(room).connect(to);
  return send;
}

/** Which kit (kit.ts) a groove is played on. */
const KITS: Record<string, Kit> = {
  "drum and bass": "tight",
  jungle: "break",
  breakbeat: "break",
  house: "round",
  techno: "punch",
  "hip hop": "dust",
  "trip hop": "dust",
  dub: "round",
  heartbeat: "round",
  downtempo: "dust",
  "two step": "wood",
  jazz: "brush",
  dubstep: "punch",
  electro: "tight",
};
export const kitFor = (groove: string | null): Kit =>
  (groove === null ? undefined : KITS[groove]) ?? "round";

/** So many strikes of each drum are drawn, one after the other, so that no two in a row are alike. */
const TURNS = 3;
/** Where each stands, from left to right. */
const STANDS: Partial<Record<Drum, number>> = {
  hat: 0.18,
  open: 0.18,
  ride: -0.24,
  rim: -0.14,
  tom: -0.2,
};
type Struck = Record<Drum, AudioBuffer>;
const drawn = new WeakMap<BaseAudioContext, Map<string, Struck>>();
function struckOn(ctx: BaseAudioContext, kit: Kit, turn: number): Struck {
  let all = drawn.get(ctx);
  if (!all) drawn.set(ctx, (all = new Map()));
  let out = all.get(kit + turn);
  if (!out) {
    out = Object.fromEntries(
      Object.entries(drumSounds(kit, ctx.sampleRate, turn)).map(([d, x]) => {
        const b = ctx.createBuffer(1, Math.max(1, x.length), ctx.sampleRate);
        b.getChannelData(0).set(x);
        return [d, b];
      }),
    ) as Struck;
    all.set(kit + turn, out);
  }
  return out;
}

const later = (fn: () => void) => {
  const id = setTimeout(fn, 400) as unknown as { unref?: () => void };
  id.unref?.(); // nothing waits for it
};

/** The drums of a kit, and a bass. */
export function drumKit(ctx: BaseAudioContext, to: AudioNode, kit: Kit = "round") {
  let now = kit;
  const turns: Partial<Record<Drum, number>> = {};
  const places = new Map<Drum, AudioNode>();
  function placeOf(d: Drum): AudioNode {
    let at = places.get(d);
    if (!at) {
      const pan = STANDS[d] ? ctx.createStereoPanner?.() : undefined;
      if (pan) {
        pan.pan.value = STANDS[d] as number;
        pan.connect(to);
      }
      places.set(d, (at = pan ?? to));
    }
    return at;
  }
  return {
    /** The first strike of each drum is drawn at once, the others when there is time. */
    use(k: Kit) {
      now = k;
      struckOn(ctx, k, 0);
      for (let turn = 1; turn < TURNS; turn++) later(() => struckOn(ctx, k, turn));
    },
    strike(d: Drum, when: number, v: number) {
      const turn = (turns[d] = ((turns[d] ?? -1) + 1) % TURNS);
      const src = ctx.createBufferSource();
      const g = ctx.createGain();
      src.buffer = (drawn.get(ctx)?.get(now + turn) ?? struckOn(ctx, now, 0))[d];
      g.gain.value = v;
      if (v < 0.9) {
        // what is struck softly is duller, not only fainter
        const f = ctx.createBiquadFilter();
        f.type = "lowpass";
        f.frequency.value = Math.min(ctx.sampleRate * 0.45, 2500 + 15000 * v);
        src.connect(f).connect(g).connect(placeOf(d));
      } else src.connect(g).connect(placeOf(d));
      src.start(when);
    },
    /** A round low note, F1–E2 at the root, with a second voice an octave up so small speakers show it. */
    bass(semitones: number, when: number, seconds: number, loud = 1) {
      // a root below F would be felt more than heard: that one goes up an octave
      const n = ((semitones % 24) + 24) % 24;
      const hz = 32.703 * Math.pow(2, (n < 5 ? n + 12 : n) / 12);
      const g = ctx.createGain();
      const end = when + seconds;
      g.gain.setValueAtTime(0, when);
      g.gain.linearRampToValueAtTime(0.42 * loud, when + 0.012);
      g.gain.setValueAtTime(0.42 * loud, Math.max(when + 0.012, end - 0.04));
      g.gain.linearRampToValueAtTime(0, end);
      const low = ctx.createBiquadFilter();
      low.type = "lowpass";
      low.frequency.value = 420;
      low.connect(g).connect(to);
      for (const [type, times, v] of [
        ["sine", 1, 1],
        ["sawtooth", 2, 0.22],
      ] as const) {
        const osc = ctx.createOscillator();
        const part = ctx.createGain();
        osc.type = type;
        osc.frequency.value = hz * times;
        part.gain.value = v;
        osc.connect(part).connect(low);
        osc.start(when);
        osc.stop(end + 0.02);
      }
    },
  };
}
