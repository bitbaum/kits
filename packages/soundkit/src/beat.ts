/**
 * Drums over a piece: named grooves, a bass in the piece's own key, and a loop
 * a person plays in on any keys they have.
 *
 * Every sound is made here, by oscillators and noise: no samples, so there is
 * nothing to download and nobody else's right in it. The arithmetic (when a
 * step falls, which step a hand meant, what tempo fits) is apart from the
 * sound, and tested; the audio clock runs the loop, not a timer, so it holds
 * its time while the page is busy or hidden.
 */
import type { Leader } from "./deck.js";
import { parseKey } from "./keys.js";
import { seeded } from "./order.js";
import type { Track } from "./catalogue.js";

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
    : ["trip hop", "hip hop", "house", "drum and bass", "breakbeat"];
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
/** What evens each groove, in dB: measured as it leaves the page, K-weighted. */
const EVEN: Record<string, number> = {
  "drum and bass": -3.5,
  jungle: -3.8,
  breakbeat: -2.4,
  house: -2.8,
  techno: -2.8,
  "hip hop": -2.4,
  "trip hop": -1,
  dub: -0.7,
  heartbeat: -1.3,
  downtempo: -6.5,
  "two step": -3.2,
  jazz: -0.7,
  dubstep: -4.4,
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
    for (const d of DRUMS) {
      const byHand = skip.delete(`${d}${step}`) ? 0 : (mine[d]?.[step] ?? 0);
      const v = Math.max(g ? grooveHit(g, d, step) : 0, byHand);
      if (!v) continue;
      kit.strike(d, when, v);
      if (d === "kick" && (g || pump)) dip(when, Math.max(pump, g?.duck ?? 0) * v);
    }
    const note = g && bass ? grooveBass(g, step) : null;
    if (note) kit.bass(root + note.semitones, when, (note.steps * 15) / bpm);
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
    setKey(k, shift = 0) {
      root = ((k ? parseKey(k)?.tonic : undefined) ?? 9) + shift;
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

/** The sounds: oscillators and one second of noise. */
export function drumKit(ctx: BaseAudioContext, to: AudioNode) {
  const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = seeded(i + 1) * 2 - 1;

  /** A gain that jumps to `v` and dies away over `seconds`. */
  function env(when: number, v: number, seconds: number): GainNode {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, when);
    g.gain.linearRampToValueAtTime(v, when + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0008, when + seconds);
    g.connect(to);
    return g;
  }
  function tone(
    type: OscillatorType,
    from: number,
    down: number,
    glide: number,
    when: number,
    v: number,
    seconds: number,
  ) {
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(from, when);
    osc.frequency.exponentialRampToValueAtTime(down, when + glide);
    osc.connect(env(when, v, seconds));
    osc.start(when);
    osc.stop(when + seconds + 0.02);
  }
  function hiss(
    kind: BiquadFilterType,
    hz: number,
    q: number,
    when: number,
    v: number,
    seconds: number,
  ) {
    const src = ctx.createBufferSource();
    src.buffer = noise;
    const f = ctx.createBiquadFilter();
    f.type = kind;
    f.frequency.value = hz;
    f.Q.value = q;
    src.connect(f).connect(env(when, v, seconds));
    src.start(when, (when * 7.3) % 0.4); // another part of the noise each time, so no two hits are alike
    src.stop(when + seconds + 0.02);
  }
  const play: Record<Drum, (t: number, v: number) => void> = {
    kick(t, v) {
      tone("sine", 160, 46, 0.09, t, 0.95 * v, 0.42);
      hiss("lowpass", 3000, 0.7, t, 0.18 * v, 0.02);
    },
    snare(t, v) {
      tone("triangle", 240, 170, 0.06, t, 0.4 * v, 0.14);
      hiss("bandpass", 3200, 0.6, t, 0.75 * v, 0.2);
    },
    clap(t, v) {
      for (const d of [0, 0.011, 0.023])
        hiss("bandpass", 1500, 1.1, t + d, 0.5 * v, d === 0.023 ? 0.2 : 0.03);
    },
    hat: (t, v) => hiss("highpass", 8500, 0.7, t, 0.28 * v, 0.045),
    open: (t, v) => hiss("highpass", 7500, 0.7, t, 0.25 * v, 0.28),
    tom: (t, v) => tone("sine", 190, 95, 0.16, t, 0.7 * v, 0.34),
    rim(t, v) {
      tone("triangle", 1750, 1650, 0.02, t, 0.35 * v, 0.035);
      hiss("bandpass", 2600, 3, t, 0.3 * v, 0.03);
    },
    ride(t, v) {
      hiss("bandpass", 9000, 4, t, 0.3 * v, 0.5);
      tone("square", 5400, 5380, 0.1, t, 0.02 * v, 0.3);
    },
  };
  return {
    strike: (d: Drum, when: number, v: number) => play[d](when, v),
    /** A round low note, F1–E2 at the root, with a second voice an octave up so small speakers show it. */
    bass(semitones: number, when: number, seconds: number) {
      // a root below F would be felt more than heard: that one goes up an octave
      const hz = 32.703 * Math.pow(2, (semitones < 5 ? semitones + 12 : semitones) / 12);
      const g = ctx.createGain();
      const end = when + seconds;
      g.gain.setValueAtTime(0, when);
      g.gain.linearRampToValueAtTime(0.42, when + 0.012);
      g.gain.setValueAtTime(0.42, Math.max(when + 0.012, end - 0.04));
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
