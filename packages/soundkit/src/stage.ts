/**
 * Where a project sounds: every track through its own strip, two shared rooms
 * (echo and reverb), a master that glues it together. The same stage plays live
 * and renders a file, so what is saved is what was heard.
 */
import { DRUMS, type Drum } from "./beat.js";
import { bentKnobs, bentMaster } from "./bend.js";
import { cloud, even, warp, type TimeMap } from "./dsp.js";
import { drumSounds, noiseSound } from "./kit.js";
import { seeded } from "./order.js";
import { isPlayed, noteKey, noteSound, playNote, rateOf, sampleOf, type Played } from "./played.js";
import {
  KNOBS,
  clipOf,
  projectSeconds,
  valueAt,
  type Clip,
  type Fx,
  type Instrument,
  type Kit,
  type Knob,
  type Project,
  type Recipe,
  type StudioTrack,
} from "./project.js";

export type Samples = {
  channels: Float32Array[];
  rate: number;
  /** The second of the recording at which it begins, where it is only a stretch of it (`takesFrom`). */
  from?: number;
};

/** One sound of a project, made from its recording. Pure arithmetic: do it in a worker. */
export function makeSound(r: Recipe, bpm: number, source: Samples | null, rate = 44100): Samples {
  if (r.make === "noise") return { channels: noiseSound(r.kind, rate, r.seconds, r.seed), rate };
  if (r.make === "note")
    return { channels: noteSound(r.play, r.note, rateOf(r.play)), rate: rateOf(r.play) };
  if (!source) throw new Error(`the recording for "${r.name}" is missing`);
  const beat = 60 / bpm;
  const by = source.from ?? 0;
  let channels: Float32Array[];
  if (r.make === "loop") {
    const map: TimeMap = r.marks.map((src, i) => ({ out: i * r.per * beat, src: src - by }));
    channels = warp(source.channels, source.rate, map, r.semitones);
    even(channels, -17, 0.98);
  } else if (r.make === "cloud") {
    let i = 0;
    channels = cloud(source.channels, source.rate, {
      from: r.from - by,
      to: r.to - by,
      seconds: r.beats * beat,
      semitones: r.semitones,
      chance: () => seeded(r.seed * 7 + i++),
    });
    even(channels, -21, 0.9);
  } else {
    channels = warp(
      source.channels,
      source.rate,
      [
        { out: 0, src: r.from - by },
        { out: r.seconds, src: r.from + r.seconds - by },
      ],
      r.semitones,
    );
  }
  return { channels, rate: source.rate };
}
/**
 * Which seconds of its recording a sound is made from, a little more on both
 * sides, or null for one that is made from none. `makeSound` hears nothing else
 * of it: a recording that comes over the network need not be there as a whole.
 */
export function takesFrom(r: Recipe): [from: number, to: number] | null {
  const [a, z] =
    r.make === "loop"
      ? [r.marks[0] ?? 0, r.marks[r.marks.length - 1] ?? 0]
      : r.make === "cloud"
        ? [r.from, r.to]
        : r.make === "take"
          ? [r.from, r.from + r.seconds]
          : [0, -1];
  return z < a ? null : [Math.max(0, Math.min(a, z) - 0.5), z + 0.5];
}
/** Says whether a sound has to be made again: the same words, the same sound. */
export const soundKey = (r: Recipe, bpm: number): string =>
  JSON.stringify(r.make === "loop" || r.make === "cloud" ? [r, bpm] : [r]);

export type Sounds = ReadonlyMap<string, AudioBuffer>;

/** Every note that an instrument somebody plays has in this piece, as sounds to be made, by the name the stage looks for. */
export function notesNeeded(p: Project): Map<string, Recipe> {
  const out = new Map<string, Recipe>();
  for (const { instrument: play, clips } of p.tracks) {
    if (!play || !isPlayed(play)) continue;
    for (const c of clips)
      if (c.kind === "notes")
        for (const { note } of c.notes) {
          const key = noteKey(play, note);
          if (!out.has(key))
            out.set(key, {
              name: play,
              source: "",
              semitones: 0,
              make: "note",
              play,
              note: sampleOf(note),
            });
        }
  }
  return out;
}
/** Seconds of a piece that have to be there before it begins; the rest is made while they sound. */
const FIRST = 5;
/**
 * Everything a project sounds with, in the order it is heard in from a beat on.
 * The `first` so many have to be there before it begins. What only lies under
 * the others, a held sound or a noise, is none of them: it joins in. Drums and
 * the instruments that are circuits are there at any time.
 */
export function soundsInTime(
  p: Project,
  from = 0,
): { list: [id: string, recipe: Recipe][]; first: number } {
  const at = new Map<string, number>();
  const hears = (id: string, beat: number) => {
    if (beat < (at.get(id) ?? Infinity)) at.set(id, beat);
  };
  const LIVE = " live"; // no recipe is called so
  for (const { instrument, clips, mute } of p.tracks)
    for (const c of clips) {
      const end = c.at + c.beats;
      if (end <= from) continue;
      if (c.kind === "sound") {
        hears(c.sound, Math.max(from, c.at));
        continue;
      }
      const played = c.kind === "notes" && instrument && isPlayed(instrument) ? instrument : null;
      for (const n of c.kind === "notes" ? c.notes : c.hits) {
        const begins = c.at + n.at;
        const beat = begins + Math.max(0, Math.ceil((from - begins) / c.loop)) * c.loop;
        if (beat >= end) continue;
        if (played && "note" in n) hears(noteKey(played, n.note), beat);
        else if (!mute) hears(LIVE, beat);
      }
    }
  const when = ([id]: [string, Recipe]) => at.get(id) ?? Infinity;
  const all: [string, Recipe][] = [...Object.entries(p.sounds), ...notesNeeded(p)];
  all.sort((a, b) => when(a) - when(b) || 0);
  const until = from + (FIRST * p.bpm) / 60;
  const soon = all.filter((x) => when(x) < until);
  const leads = soon.filter(([, r]) => r.make !== "cloud" && r.make !== "noise");
  const first = leads.length || (at.get(LIVE) ?? Infinity) < until ? leads : soon;
  return { list: [...first, ...all.filter((x) => !first.includes(x))], first: first.length };
}
/** Notes nobody had foreseen: what a hand plays on the keys. */
const foundOnTheWay = new Map<string, AudioBuffer>();

// ---- the instruments that are circuits; those that people play are in played.ts

const hzOf = (note: number) => 440 * Math.pow(2, (note - 69) / 12);

/** One note of an instrument from `t` for `len` seconds; gives back when it has died away. */
export function sound(
  ctx: BaseAudioContext,
  to: AudioNode,
  name: Exclude<Instrument, Played>,
  note: number,
  t: number,
  len: number,
  loud: number,
): number {
  const hz = hzOf(note);
  const out = ctx.createGain();
  out.connect(to);
  let ends = t + len;
  const osc = (type: OscillatorType, f: number, cents: number, into: AudioNode, stop: number) => {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = f;
    o.detune.value = cents;
    o.connect(into);
    o.start(t);
    o.stop(stop);
    ends = Math.max(ends, stop);
    return o;
  };
  /** Rises to `v`, sinks to `hold` of it, and lets go. */
  const env = (
    v: number,
    rise: number,
    sink: number,
    hold: number,
    go: number,
    into: AudioNode = out,
  ) => {
    const g = ctx.createGain();
    const p = g.gain;
    const top = Math.max(0.0002, v * loud);
    const end = t + Math.max(len, rise);
    p.setValueAtTime(0, t);
    p.linearRampToValueAtTime(top, t + rise);
    p.setTargetAtTime(top * hold, t + rise, sink / 3);
    p.setTargetAtTime(0, end, go / 4);
    g.connect(into);
    return { g, stop: end + go * 1.6 };
  };
  const low = (
    from: number,
    top: number,
    end: number,
    q: number,
    rise: number,
    into: AudioNode,
  ) => {
    const f = ctx.createBiquadFilter();
    f.type = "lowpass";
    f.Q.value = q;
    f.frequency.automationRate = "k-rate";
    f.frequency.setValueAtTime(from, t);
    f.frequency.linearRampToValueAtTime(top, t + rise);
    f.frequency.setTargetAtTime(end, t + rise, Math.max(0.05, len / 3));
    f.connect(into);
    return f;
  };
  /** One sine bends another: electric pianos and bells. */
  const bent = (ratio: number, depth: number, fade: number, v: number, ring: number, times = 1) => {
    const e = env(v, 0.003, ring, 0.02, 0.25);
    const carrier = osc("sine", hz * times, 0, e.g, e.stop);
    const m = ctx.createGain();
    m.gain.setValueAtTime(hz * depth * loud, t);
    m.gain.exponentialRampToValueAtTime(Math.max(0.01, hz * depth * 0.02), t + fade);
    osc("sine", hz * ratio, 0, m, e.stop);
    m.connect(carrier.frequency);
  };
  switch (name) {
    case "keys":
      bent(1, 1.1, 0.7, 0.3, 1.8);
      bent(14, 0.35, 0.09, 0.07, 0.5);
      break;
    case "bell":
      bent(3.51, 1.6, 1.4, 0.2, 2.6);
      bent(1.41, 0.7, 0.8, 0.08, 1.8, 2);
      break;
    case "glass": {
      const e = env(0.24, 0.07, 1.5, 0.5, 1.2);
      osc("sine", hz, 0, e.g, e.stop);
      const h = env(0.08, 0.14, 1.2, 0.4, 0.9);
      osc("sine", hz * 2, 6, h.g, h.stop);
      osc("sine", hz * 3.01, -5, h.g, h.stop);
      break;
    }
    case "pluck": {
      const e = env(0.34, 0.002, 0.5, 0.02, 0.25);
      const f = low(hz * 9, hz * 9, hz * 1.2, 1.5, 0.004, e.g);
      f.frequency.setTargetAtTime(hz * 1.2, t + 0.004, 0.09);
      osc("sawtooth", hz, -4, f, e.stop);
      osc("triangle", hz, 5, f, e.stop);
      break;
    }
    case "reed": {
      const e = env(0.24, Math.min(0.12, len * 0.3), 1, 0.85, 0.3);
      const f = low(600, 1700, 1300, 1, 0.15, e.g);
      const o = osc("sawtooth", hz, 0, f, e.stop);
      const shake = ctx.createGain();
      shake.gain.setValueAtTime(0, t);
      shake.gain.linearRampToValueAtTime(hz * 0.007, t + 0.6);
      osc("sine", 5.2, 0, shake, e.stop);
      shake.connect(o.frequency);
      break;
    }
    case "tape pad":
    case "warm pad": {
      const tape = name === "tape pad";
      const rise = Math.min(0.9, len * 0.4);
      const e = env(0.13, rise, 2, 0.85, 1.2);
      const f = low(
        tape ? 320 : 500,
        tape ? 1150 : 1900,
        tape ? 600 : 1200,
        0.6,
        Math.max(rise, len * 0.35),
        e.g,
      );
      for (const [type, cents] of (tape
        ? [
            ["sawtooth", -11],
            ["triangle", 9],
            ["square", 3],
          ]
        : [
            ["sawtooth", -7],
            ["sawtooth", 6],
          ]) as [OscillatorType, number][])
        osc(type, hz, cents, f, e.stop);
      osc("sine", hz / 2, 0, f, e.stop);
      break;
    }
    case "stab": {
      const e = env(0.2, 0.004, 0.3, 0.1, 0.25);
      const f = low(1900, 2100, 380, 3, 0.01, e.g);
      for (const cents of [-12, 0, 11]) osc("sawtooth", hz, cents, f, e.stop);
      break;
    }
    case "lead": {
      const e = env(0.18, 0.02, 0.6, 0.7, 0.3);
      const f = low(900, 3200, 1700, 3, 0.08, e.g);
      osc("sawtooth", hz, -6, f, e.stop);
      osc("square", hz, 6, f, e.stop);
      break;
    }
    case "sub": {
      const e = env(0.62, 0.012, 1.4, 0.8, 0.09);
      osc("sine", hz, 0, e.g, e.stop);
      const h = env(0.1, 0.008, 0.4, 0.4, 0.07);
      osc("triangle", hz * 2, 0, h.g, h.stop);
      break;
    }
    case "round bass": {
      const e = env(0.6, 0.008, 0.8, 0.6, 0.09);
      const f = low(620, 700, 240, 1.2, 0.01, e.g);
      osc("sawtooth", hz, 0, f, e.stop);
      osc("sine", hz, 0, e.g, e.stop);
      break;
    }
    case "saw bass": {
      const e = env(0.4, 0.005, 0.7, 0.65, 0.07);
      const f = low(1500, 1700, 420, 2.5, 0.01, e.g);
      osc("sawtooth", hz, -7, f, e.stop);
      osc("sawtooth", hz, 7, f, e.stop);
      osc("square", hz / 2, 0, f, e.stop);
      break;
    }
    case "wobble": {
      const e = env(0.36, 0.006, 1.2, 0.85, 0.07);
      const f = ctx.createBiquadFilter();
      f.type = "lowpass";
      f.Q.value = 7;
      f.frequency.automationRate = "k-rate";
      // it opens and shuts a whole number of times in its note, so it is in time at any tempo
      const turns = Math.max(1, Math.round(len / (loud > 0.86 ? 0.21 : 0.14)));
      const way = Float32Array.from({ length: Math.min(4096, turns * 24 + 1) }, (_, i) => {
        const x = (i / Math.min(4095, turns * 24)) * turns;
        return 130 * Math.pow(16, 0.5 - 0.5 * Math.cos(2 * Math.PI * x));
      });
      f.frequency.setValueCurveAtTime(way, t, Math.max(0.05, len));
      f.connect(e.g);
      osc("sawtooth", hz, -9, f, e.stop);
      osc("sawtooth", hz, 9, f, e.stop);
      osc("square", hz * 2, 3, f, e.stop);
      osc("sine", hz, 0, e.g, e.stop);
      break;
    }
    case "growl": {
      const e = env(0.42, 0.01, 1, 0.8, 0.08);
      const f = low(380, 900, 420, 2, Math.min(0.25, len * 0.4), e.g);
      osc("sawtooth", hz, -14, f, e.stop);
      osc("sawtooth", hz, 13, f, e.stop);
      osc("sine", hz, 0, e.g, e.stop);
      break;
    }
  }
  return ends;
}

// ---- the strips

const curves = new Map<string, Float32Array<ArrayBuffer>>();
function curve(kind: "drive" | "crush", amount: number): Float32Array<ArrayBuffer> {
  const step = Math.round(amount * 40);
  const key = kind + step;
  let c = curves.get(key);
  if (!c) {
    const a = step / 40;
    c = new Float32Array(4097);
    for (let i = 0; i < c.length; i++) {
      const x = i / 2048 - 1;
      if (kind === "drive") {
        const k = 1 + a * 9;
        // a little lopsided, as tape and valves are
        // more of it is dirtier, hardly louder: the push is taken back out
        c[i] = (Math.tanh(k * x + a * 0.25) - Math.tanh(a * 0.25)) / Math.pow(k, 0.78);
      } else {
        const n = Math.pow(2, 9 - a * 6.4);
        c[i] = Math.round(x * n) / n;
      }
    }
    curves.set(key, c);
  }
  return c;
}

type Strip = {
  into: GainNode;
  gain: GainNode;
  duck: GainNode;
  meter: AnalyserNode | null;
  set(t: StudioTrack, heard: boolean, p: Project): void;
  move(k: Knob | "gain", v: number, when: number, over: number): void;
};
type Rooms = {
  echo: GainNode;
  space: GainNode;
  /** One uneven motor for every tape, and one for each side of every chorus. */
  motor: AudioNode;
  sides: readonly AudioNode[];
};

/** `begun`: how long they have been turning already, so a piece rendered in parts wavers as one. */
function wobble(
  ctx: BaseAudioContext,
  parts: readonly (readonly [number, number])[],
  begun: number,
): AudioNode {
  const out = ctx.createGain();
  for (const [hz, by] of parts) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.value = hz;
    if (begun) {
      const turn = 2 * Math.PI * ((hz * begun) % 1);
      o.setPeriodicWave(
        ctx.createPeriodicWave(
          Float32Array.from([0, Math.sin(turn)]),
          Float32Array.from([0, Math.cos(turn)]),
          { disableNormalization: true },
        ),
      );
    }
    g.gain.value = by;
    o.connect(g).connect(out);
    o.start();
  }
  return out;
}

/** A knob where the point that bends the whole takes it. */
const withBend = (k: Knob | "gain", v: number, more: Partial<Fx>) =>
  k === "gain" || !more[k] ? v : Math.min(1, v + more[k]);

const tones = (v: number) => ({
  low: v < 0 ? 18000 * Math.pow(0.012, -v) : 18000,
  high: v > 0 ? 20 * Math.pow(45, v) : 20,
});

function strip(ctx: BaseAudioContext, to: AudioNode, rooms: Rooms, live: boolean): Strip {
  const into = ctx.createGain();
  const crush = ctx.createWaveShaper();
  const drive = ctx.createWaveShaper();
  const cut = ctx.createBiquadFilter();
  const dull = ctx.createBiquadFilter();
  const thin = ctx.createBiquadFilter();
  const tape = ctx.createDelay(0.06);
  const chorusIn = ctx.createGain();
  const duck = ctx.createGain();
  const gain = ctx.createGain();
  const pan = ctx.createStereoPanner();
  const echo = ctx.createGain();
  const space = ctx.createGain();
  cut.type = "highpass";
  dull.type = "lowpass";
  thin.type = "highpass";
  cut.Q.value = thin.Q.value = 0.5;
  dull.Q.value = 0.8;
  for (const f of [cut, dull, thin]) f.frequency.automationRate = "k-rate";
  tape.delayTime.value = 0.02;
  // tape and chorus are only in the way when they are turned up: a delay that moves costs work for every sample
  const wow = ctx.createGain();
  wow.gain.value = 0;
  wow.connect(tape.delayTime);
  chorusIn.gain.value = 0;
  into.connect(crush).connect(drive).connect(cut).connect(dull).connect(thin);
  let taped: boolean | null = null;
  let last: AudioNode = thin;
  function tapeIn(on: boolean) {
    if (on === taped) return;
    if (taped === false) thin.disconnect(duck);
    if (taped) {
      thin.disconnect(tape);
      tape.disconnect();
      rooms.motor.disconnect(wow);
    }
    taped = on;
    if (chorused) last.disconnect(chorusIn);
    if (on) {
      rooms.motor.connect(wow);
      thin.connect(tape).connect(duck);
    } else thin.connect(duck);
    last = on ? tape : thin;
    if (chorused) last.connect(chorusIn);
  }
  let chorused = false;
  const copies: { d: DelayNode; g: GainNode }[] = [];
  function chorusOn(on: boolean) {
    if (on === chorused) return;
    chorused = on;
    if (!copies.length)
      // two late, wandering copies, one on each side
      [-1, 1].forEach((side) => {
        const d = ctx.createDelay(0.05);
        const g = ctx.createGain();
        const p = ctx.createStereoPanner();
        d.delayTime.value = side < 0 ? 0.014 : 0.019;
        g.gain.value = 0.0032;
        p.pan.value = side * 0.8;
        g.connect(d.delayTime);
        chorusIn.connect(d).connect(p).connect(duck);
        copies.push({ d, g });
      });
    copies.forEach(({ g }, i) => {
      const lfo = rooms.sides[i] as AudioNode;
      if (on) lfo.connect(g);
      else lfo.disconnect(g);
    });
    if (on) last.connect(chorusIn);
    else last.disconnect(chorusIn);
  }
  tapeIn(false);
  duck.connect(gain).connect(pan).connect(to);
  pan.connect(echo).connect(rooms.echo);
  pan.connect(space).connect(rooms.space);
  let meter: AnalyserNode | null = null;
  if (live) {
    meter = ctx.createAnalyser();
    meter.fftSize = 512;
    pan.connect(meter);
  }
  const place = (param: AudioParam, v: number, when: number, over: number) => {
    if (over > 0) param.linearRampToValueAtTime(v, when + over);
    else if (live) param.setTargetAtTime(v, when, 0.02);
    else param.setValueAtTime(v, when);
  };
  let trim = 1;
  const move: Strip["move"] = (k, v, when, over) => {
    if (k === "gain") place(gain.gain, v * trim, when, over);
    else if (k === "cut") place(cut.frequency, 20 * Math.pow(40, v), when, over);
    else if (k === "tone") {
      place(dull.frequency, tones(v).low, when, over);
      place(thin.frequency, tones(v).high, when, over);
    } else if (k === "wow") {
      if (v > 0.005) tapeIn(true);
      place(wow.gain, v * 0.0042, when, over);
    } else if (k === "chorus") {
      if (v > 0.005) chorusOn(true);
      place(chorusIn.gain, v * 0.7, when, over);
    } else if (k === "echo") place(echo.gain, v * 0.8, when, over);
    else if (k === "space") place(space.gain, v * 0.9, when, over);
    else if (k === "drive") drive.curve = v > 0.01 ? curve("drive", v) : null;
    else if (k === "crush") crush.curve = v > 0.01 ? curve("crush", v) : null;
  };
  return {
    into,
    gain,
    duck,
    meter,
    move,
    set(t, heard, p) {
      const now = ctx.currentTime;
      const more = bentKnobs(p.bend, t.role);
      pan.pan.value = t.pan;
      for (const k of KNOBS) if (!t.moves?.[k]?.length) move(k, withBend(k, t.fx[k], more), now, 0);
      if (!t.moves?.gain?.length || !heard) {
        trim = TRIM[t.role];
        move("gain", heard ? t.gain : 0, now, 0);
      }
    },
  };
}

/** What each part is multiplied by, so that 0.8 on every fader is a balanced mix. */
const TRIM: Record<StudioTrack["role"], number> = {
  original: 1,
  cloud: 1.7,
  drums: 1.75,
  bass: 0.72,
  chords: 1,
  lead: 2.1,
  noise: 3.2,
  mine: 1.3,
};

/**
 * A room: eight echoes of unrelated lengths that feed one another through one
 * sum (a feedback delay network with a Householder matrix, after Jot 1991),
 * duller each time round. A fifth of the work of a convolver, and it can change
 * its size while it sounds.
 */
function roomIn(ctx: BaseAudioContext, from: AudioNode, to: AudioNode) {
  const times = [0.0311, 0.0373, 0.0439, 0.0523, 0.0617, 0.0727, 0.0853, 0.1009];
  // two all-passes and a short wait blur the single echoes before they go round
  let head: AudioNode = from;
  for (const time of [0.0047, 0.0113]) {
    const into = ctx.createGain();
    const delay = ctx.createDelay(0.05);
    const back = ctx.createGain();
    const past = ctx.createGain();
    const out = ctx.createGain();
    delay.delayTime.value = time;
    back.gain.value = 0.62;
    past.gain.value = -0.62;
    head.connect(into);
    into.connect(delay).connect(out);
    delay.connect(back).connect(into);
    into.connect(past).connect(out);
    head = out;
  }
  const sum = ctx.createGain();
  sum.gain.value = -2 / times.length;
  const sides = ctx.createChannelMerger(2);
  const backs = times.map((time, i) => {
    const delay = ctx.createDelay(0.2);
    const soft = ctx.createBiquadFilter();
    const back = ctx.createGain();
    const tap = ctx.createGain();
    delay.delayTime.value = time;
    soft.type = "lowpass";
    soft.frequency.value = 5200 - i * 280;
    soft.Q.value = -3; // no bump at the corner: in a loop it would grow
    tap.gain.value = i % 4 < 2 ? 0.36 : -0.36;
    head.connect(delay);
    delay.connect(soft).connect(back);
    back.connect(delay);
    back.connect(sum);
    sum.connect(delay);
    soft.connect(tap).connect(sides, 0, i % 2);
    return back.gain;
  });
  sides.connect(to);
  return (seconds: number, when: number) =>
    backs.forEach((g, i) =>
      g.setTargetAtTime(Math.pow(0.001, (times[i] as number) / seconds), when, 0.02),
    );
}

export type Stage = {
  /** Put in what begins between two beats; `origin` is the clock time of beat 0. `joining` also starts what is already under way. */
  put(from: number, to: number, origin: number, joining?: boolean): void;
  /** A changed project: knobs at once, clips from the next `put`. */
  set(p: Project, sounds: Sounds): void;
  /** Stop what sounds, quickly but without a click. */
  hush(when?: number): void;
  /** For playing by hand. */
  strike(track: string, drum: Drum, loud: number, when: number): void;
  /** Sounds until the function it gives back is called. */
  note(track: string, note: number, loud: number, when: number): () => void;
  /** 0 to 1 per track, and "" for the whole. */
  level(track: string): number;
  out: AudioNode;
};

/** `hears`: only these tracks, for a file of one part. `begun`: seconds of the piece that are past. */
export function openStage(
  ctx: BaseAudioContext,
  to: AudioNode,
  first: Project,
  firstSounds: Sounds,
  o: { live?: boolean; hears?: readonly string[]; begun?: number } = {},
): Stage {
  let p = first;
  let sounds = firstSounds;
  const begun = o.begun ?? 0;
  const beat = () => 60 / p.bpm;

  // the master: rooms and strips meet, are glued, warmed, and held under the ceiling
  const sum = ctx.createGain();
  sum.gain.value = 0.36; // eight parts at once still leave the glue room to work
  const glue = ctx.createDynamicsCompressor();
  glue.threshold.value = -18;
  glue.knee.value = 12;
  glue.ratio.value = 2.2;
  glue.attack.value = 0.02;
  glue.release.value = 0.18;
  const warm = ctx.createWaveShaper();
  warm.oversample = "2x";
  const dull = ctx.createBiquadFilter();
  dull.type = "lowpass";
  dull.Q.value = 0.5;
  const thin = ctx.createBiquadFilter();
  thin.type = "highpass";
  thin.frequency.value = 26;
  const tape = ctx.createDelay(0.06);
  tape.delayTime.value = 0.015;
  const air = ctx.createBiquadFilter();
  air.type = "highshelf";
  air.frequency.value = 3800;
  const wow = ctx.createGain();
  wobble(
    ctx,
    [
      [0.44, 1],
      [5.1, 0.05],
    ],
    begun,
  ).connect(wow);
  wow.connect(tape.delayTime);
  const level = ctx.createGain();
  const under = ctx.createGain();
  const roof = ctx.createDynamicsCompressor();
  roof.threshold.value = -3;
  roof.knee.value = 0;
  roof.ratio.value = 20;
  roof.attack.value = 0.002;
  roof.release.value = 0.08;
  sum
    .connect(glue)
    .connect(warm)
    .connect(dull)
    .connect(thin)
    .connect(air)
    .connect(tape)
    .connect(level)
    .connect(roof)
    .connect(under)
    .connect(to);

  under.gain.value = 0.8; // a compressor makes up more than it took: this takes that back
  const echoIn = ctx.createGain();
  const late = ctx.createDelay(2);
  const back = ctx.createGain();
  const worn = ctx.createBiquadFilter();
  const bare = ctx.createBiquadFilter();
  const echoOut = ctx.createGain();
  worn.type = "lowpass";
  worn.frequency.value = 2600;
  worn.Q.value = 0;
  bare.type = "highpass";
  bare.frequency.value = 220;
  bare.Q.value = 0;
  // the repeats cross from side to side
  const other = ctx.createDelay(2);
  const left = ctx.createStereoPanner();
  const right = ctx.createStereoPanner();
  left.pan.value = -0.6;
  right.pan.value = 0.6;
  echoIn.connect(late).connect(worn).connect(bare).connect(left).connect(echoOut);
  bare.connect(other).connect(right).connect(echoOut);
  other.connect(back).connect(late);
  echoOut.connect(sum);
  const spaceIn = ctx.createGain();
  const spaceOut = ctx.createGain();
  spaceIn.channelCount = 1;
  spaceIn.channelCountMode = "explicit";
  const roomSize = roomIn(ctx, spaceIn, spaceOut);
  spaceOut.connect(sum);
  echoOut.connect(spaceIn);
  const rooms: Rooms = {
    echo: echoIn,
    space: spaceIn,
    motor: wobble(
      ctx,
      [
        [0.53, 1],
        [0.91, 0.45],
        [6.3, 0.05],
      ],
      begun,
    ),
    sides: [wobble(ctx, [[0.41, 1]], begun), wobble(ctx, [[0.57, 1]], begun)],
  };
  let whole: AnalyserNode | null = null;
  if (o.live) {
    whole = ctx.createAnalyser();
    whole.fftSize = 512;
    under.connect(whole);
  }

  const strips = new Map<string, Strip>();
  const kits = new Map<string, Record<Drum, AudioBuffer>[]>();
  const backwards = new Map<AudioBuffer, AudioBuffer>();
  let sounding: { clip: Clip; src: AudioBufferSourceNode; g: GainNode; ends: number }[] = [];
  let ways: { track: string; g: GainNode; ends: number }[] = [];

  function kitOf(kit: Kit): Record<Drum, AudioBuffer>[] {
    let k = kits.get(kit);
    if (!k)
      kits.set(
        kit,
        (k = [0, 1, 2].map((turn) => {
          const s = drumSounds(kit, ctx.sampleRate, turn);
          return Object.fromEntries(
            DRUMS.map((d) => {
              const b = ctx.createBuffer(1, s[d].length, ctx.sampleRate);
              b.getChannelData(0).set(s[d]);
              return [d, b];
            }),
          ) as Record<Drum, AudioBuffer>;
        })),
      );
    return k;
  }
  const PANS: Record<Drum, number> = {
    kick: 0,
    snare: 0.03,
    clap: -0.08,
    hat: 0.22,
    open: 0.22,
    tom: -0.25,
    rim: -0.2,
    ride: -0.28,
  };
  // a place for each drum, not one for each hit: a piece has thousands of hits
  const places = new WeakMap<AudioNode, Partial<Record<Drum, StereoPannerNode>>>();
  function placeOf(into: AudioNode, drum: Drum): StereoPannerNode {
    let all = places.get(into);
    if (!all) places.set(into, (all = {}));
    let side = all[drum];
    if (!side) {
      side = all[drum] = ctx.createStereoPanner();
      side.pan.value = PANS[drum];
      side.connect(into);
    }
    return side;
  }
  function hit(kit: Kit, drum: Drum, loud: number, when: number, into: AudioNode, turn: number) {
    const src = ctx.createBufferSource();
    const g = ctx.createGain();
    src.buffer = (kitOf(kit)[turn % 3] as Record<Drum, AudioBuffer>)[drum];
    g.gain.value = loud * loud * 0.3 + loud * 0.7;
    src.connect(g).connect(placeOf(into, drum));
    src.start(Math.max(ctx.currentTime, when));
  }
  function play(
    to: AudioNode,
    name: Instrument,
    note: number,
    t: number,
    len: number,
    loud: number,
  ) {
    if (!isPlayed(name)) return sound(ctx, to, name, note, t, len, loud);
    const key = noteKey(name, note);
    let b = sounds.get(key) ?? foundOnTheWay.get(key);
    if (!b) {
      const made = noteSound(name, sampleOf(note), rateOf(name));
      b = ctx.createBuffer(2, (made[0] as Float32Array).length, rateOf(name));
      made.forEach((d, i) => (b as AudioBuffer).getChannelData(i).set(d));
      foundOnTheWay.set(key, b);
      if (foundOnTheWay.size > 40)
        foundOnTheWay.delete(foundOnTheWay.keys().next().value as string);
    }
    return playNote(ctx, to, name, b, note, t, len, loud);
  }
  const heard = (t: StudioTrack) =>
    o.hears ? o.hears.includes(t.id) : !t.mute && (!p.tracks.some((x) => x.solo) || t.solo);

  function set(next: Project, nextSounds: Sounds) {
    const old = p;
    p = next;
    sounds = nextSounds;
    const m = bentMaster(p);
    const now = ctx.currentTime;
    warm.curve = curve("drive", m.drive);
    dull.frequency.setTargetAtTime(tones(m.tone).low, now, 0.02);
    thin.frequency.setTargetAtTime(m.thin, now, 0.02);
    air.gain.setTargetAtTime(m.shelf, now, 0.02);
    wow.gain.setTargetAtTime(m.wow * 0.003, now, 0.02);
    level.gain.setTargetAtTime(p.master.gain * 1.05 * m.level, now, 0.02);
    const late3 = Math.min(1.9, beat() * 0.75);
    late.delayTime.setTargetAtTime(late3, now, 0.05);
    other.delayTime.setTargetAtTime(late3, now, 0.05);
    back.gain.setTargetAtTime(0.2 + m.echo * 0.42, now, 0.02);
    echoOut.gain.setTargetAtTime(0.75, now, 0.02);
    spaceOut.gain.setTargetAtTime(0.5 + m.space * 0.6, now, 0.02);
    roomSize(1.4 + m.space * 4, now);
    for (const t of p.tracks) {
      if (!o.live && !heard(t)) continue; // a file needs no strip for what is silent
      let s = strips.get(t.id);
      if (!s) strips.set(t.id, (s = strip(ctx, sum, rooms, !!o.live)));
      if (
        old === p ||
        old.bend !== p.bend ||
        old.tracks.find((x) => x.id === t.id) !== t ||
        old.tracks.some((x) => x.solo) ||
        p.tracks.some((x) => x.solo)
      )
        s.set(t, heard(t), p);
    }
    for (const [id, s] of strips)
      if (!p.tracks.some((t) => t.id === id)) {
        s.gain.disconnect();
        strips.delete(id);
      }
    // a clip that was taken away or changed while it sounds stops
    for (const x of sounding) if (clipOf(p, x.clip.id)?.clip !== x.clip) fadeOut(x);
    sounding = sounding.filter((x) => clipOf(p, x.clip.id)?.clip === x.clip);
  }
  function fadeOut(x: { src: AudioBufferSourceNode; g: GainNode }, when = ctx.currentTime) {
    x.g.gain.cancelScheduledValues(when);
    x.g.gain.setTargetAtTime(0, when, 0.012);
    try {
      x.src.stop(when + 0.08);
    } catch {
      /* it had not begun */
    }
  }

  function startSound(
    c: Extract<Clip, { kind: "sound" }>,
    into: AudioNode,
    origin: number,
    at: number,
  ) {
    let b = sounds.get(c.sound);
    if (!b) return;
    const s = beat();
    const late1 = Math.max(0, at - c.at); // beats already gone
    const t = origin + (c.at + late1) * s;
    const src = ctx.createBufferSource();
    const g = ctx.createGain();
    let offset = c.from * s + late1 * s;
    if (c.reverse) {
      let r = backwards.get(b);
      if (!r) {
        r = ctx.createBuffer(b.numberOfChannels, b.length, b.sampleRate);
        for (let k = 0; k < b.numberOfChannels; k++)
          r.getChannelData(k).set(Float32Array.from(b.getChannelData(k)).reverse());
        backwards.set(b, r);
      }
      offset = b.duration - (c.from + c.beats) * s + late1 * s;
      b = r;
    }
    src.buffer = b;
    const lasts = (c.beats - late1) * s;
    const go = Math.min(lasts, b.duration - offset);
    if (go <= 0.003) return;
    const rise = late1 ? 0.01 : Math.min(c.in * s, lasts / 2);
    const fall = Math.min(c.out * s, lasts / 2);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(c.gain, t + Math.max(0.002, rise));
    g.gain.setValueAtTime(c.gain, Math.max(t + Math.max(0.002, rise), t + lasts - fall));
    g.gain.linearRampToValueAtTime(0, t + lasts);
    src.connect(g).connect(into);
    src.start(Math.max(ctx.currentTime, t), Math.max(0, offset), go);
    sounding.push({ clip: c, src, g, ends: t + lasts });
  }

  const swung = (at: number) => {
    // a sixteenth on the grid's second half leans back by the swing
    const s = at * 4;
    const i = Math.round(s);
    return i % 2 === 1 && Math.abs(s - i) < 0.12 ? (i - 1 + p.swing * 2 + (s - i)) / 4 : at;
  };

  function put(from: number, to: number, origin: number, joining = false) {
    const s = beat();
    const now = ctx.currentTime;
    for (const w of ways) if (w.ends < now) w.g.disconnect();
    ways = ways.filter((w) => w.ends >= now);
    sounding = sounding.filter((x) => x.ends >= now);
    const kicks: { t: number; v: number }[] = [];
    for (const t of p.tracks) {
      const lane = strips.get(t.id);
      if (!lane) continue;
      const on = heard(t);
      const more = bentKnobs(p.bend, t.role);
      for (const [k, list] of Object.entries(t.moves ?? {}) as [
        Knob | "gain",
        { at: number; to: number }[],
      ][]) {
        if (!list.length || (k === "gain" && !on)) continue;
        const at = (x: number) => withBend(k, valueAt(list, x) as number, more);
        if (k === "drive" || k === "crush") {
          lane.move(k, at(from), now, 0);
          continue;
        }
        if (joining) lane.move(k, at(from), Math.max(now, origin + from * s), 0);
        for (let x = Math.ceil(from * 2) / 2; x < to; x += 0.5)
          lane.move(k, at(x), Math.max(now, origin + x * s), 0.0001);
      }
      if (!on && !o.live) continue;
      let way: GainNode | null = null;
      let ends = 0;
      const out = () => {
        if (!way) {
          way = ctx.createGain();
          way.connect(lane.into);
        }
        return way;
      };
      for (const c of t.clips) {
        const begins = c.at >= from && c.at < to;
        const under = joining && c.at < from && c.at + c.beats > from;
        if (c.kind === "sound") {
          if (
            (begins || under) &&
            !sounding.some((x) => x.clip === c && x.ends > origin + from * s + 0.05)
          )
            startSound(c, lane.into, origin, Math.max(c.at, begins ? c.at : from));
          continue;
        }
        const a = Math.max(from, c.at);
        const z = Math.min(to, c.at + c.beats);
        if (z <= a) continue;
        for (let round = Math.floor((a - c.at) / c.loop); c.at + round * c.loop < z; round++) {
          const base = c.at + round * c.loop;
          const list: readonly { at: number }[] = c.kind === "notes" ? c.notes : c.hits;
          list.forEach((n, i) => {
            const at = base + n.at;
            if (at < a - 1e-6 || at >= z - 1e-6) return;
            const when = origin + (base + swung(n.at)) * s;
            if (when < now - 0.03) return;
            if (c.kind === "notes") {
              const x = n as (typeof c.notes)[number];
              const len = Math.min(x.beats, c.at + c.beats - at) * s;
              ends = Math.max(
                ends,
                play(out(), t.instrument ?? "felt", x.note, Math.max(now, when), len, x.loud),
              );
            } else {
              const x = n as (typeof c.hits)[number];
              hit(t.kit ?? "round", x.drum, x.loud, when, out(), i + round);
              ends = Math.max(ends, when + 1.2);
              if (x.drum === "kick" && on) kicks.push({ t: when, v: x.loud });
            }
          });
        }
      }
      if (way) ways.push({ track: t.id, g: way, ends: ends + 0.2 });
    }
    // everything else makes room for the kick
    kicks.sort((a, b) => a.t - b.t);
    if (kicks.length)
      for (const t of p.tracks) {
        if (t.fx.duck < 0.02 || t.kit) continue;
        const g = strips.get(t.id)?.duck.gain;
        if (!g) continue;
        kicks.forEach((k, i) => {
          const at = Math.max(now, k.t);
          g.setTargetAtTime(1 - t.fx.duck * 0.75 * k.v, at, 0.006);
          const again = Math.min(0.055, ((kicks[i + 1]?.t ?? Infinity) - k.t) / 2);
          g.setTargetAtTime(1, at + again, 0.09);
        });
      }
  }

  set(first, firstSounds);
  for (const t of first.tracks) strips.get(t.id)?.set(t, heard(t), first);
  const heights = new Float32Array(512);
  return {
    put,
    set,
    out: under,
    hush(when = ctx.currentTime) {
      sounding.forEach((x) => fadeOut(x, when));
      sounding = [];
      for (const w of ways) {
        w.g.gain.setTargetAtTime(0, when, 0.012);
        w.ends = when + 0.1;
      }
      for (const s of strips.values()) {
        s.duck.gain.cancelScheduledValues(when);
        s.duck.gain.setTargetAtTime(1, when, 0.01);
      }
    },
    strike(id, drum, loud, when) {
      const t = p.tracks.find((x) => x.id === id);
      const s = strips.get(id);
      if (t && s) hit(t.kit ?? "round", drum, loud, when, s.into, Math.floor(when * 7));
    },
    note(id, note, loud, when) {
      const t = p.tracks.find((x) => x.id === id);
      const s = strips.get(id);
      if (!t || !s) return () => {};
      const g = ctx.createGain();
      g.connect(s.into);
      play(g, t.instrument ?? "felt", note, when, 12, loud);
      return () => {
        // a finger that only touched still makes a note
        const end = Math.max(ctx.currentTime, when + 0.12);
        g.gain.setTargetAtTime(0, end, 0.09);
        setTimeout(() => g.disconnect(), (end - ctx.currentTime + 0.9) * 1000);
      };
    },
    level(id) {
      const m = id ? strips.get(id)?.meter : whole;
      if (!m) return 0;
      m.getFloatTimeDomainData(heights);
      let top = 0;
      for (const x of heights) top = Math.max(top, Math.abs(x));
      return Math.min(1, top);
    },
  };
}

const TAIL = 4; // seconds for the rooms to ring out

const STEP = 8; // beats put in at a time

/** From one beat to another, begun early enough that rooms and glue are as they would be. */
async function stretch(
  p: Project,
  sounds: Sounds,
  rate: number,
  from: number,
  to: number,
  tracks: readonly string[] | undefined,
  told: (part: number) => void,
): Promise<{ b: AudioBuffer; skip: number }> {
  const s = 60 / p.bpm;
  const longest = Math.max(
    0,
    ...p.tracks.flatMap((t) =>
      t.clips.flatMap((c) => (c.kind === "notes" ? c.notes.map((n) => n.beats) : [])),
    ),
  );
  const early = Math.max(0, from - Math.ceil((6 / s + longest) / STEP) * STEP);
  const end = to >= p.beats ? projectSeconds(p) + TAIL : to * s;
  const ctx = new OfflineAudioContext(2, Math.ceil((end - early * s) * rate) + SEAM, rate);
  const origin = -early * s;
  const stage = openStage(ctx, ctx.destination, p, sounds, {
    begun: early * s,
    ...(tracks ? { hears: tracks } : {}),
  });
  stage.put(early, early + STEP * 2, origin, true);
  // a little past the end, for the seam
  const last = Math.min(p.beats, to + (to < p.beats ? 1 : 0));
  for (let b = early + STEP * 2; b < last; b += STEP)
    void ctx.suspend((b - STEP) * s + origin).then(() => {
      told((b - early) / (last - early));
      stage.put(b, Math.min(p.beats, b + STEP), origin);
      void ctx.resume();
    });
  const b = await ctx.startRendering();
  told(1);
  return { b, skip: Math.round((from - early) * s * rate) };
}
const SEAM = 512; // samples in which one stretch hands over to the next

/** Every sound of a project, for `renderProject` and `renderAlong` where no studio is open. `told`: how many of how many. */
export async function soundsFor(
  p: Project,
  make: (recipe: Recipe, bpm: number) => Promise<Samples>,
  told?: (done: number, of: number) => void,
): Promise<Sounds> {
  const list = [...Object.entries(p.sounds), ...notesNeeded(p)];
  const out = new Map<string, AudioBuffer>();
  await Promise.all(
    list.map(async ([id, r]) => {
      const { channels, rate } = await make(r, p.bpm);
      const b = new AudioBuffer({
        numberOfChannels: Math.max(1, channels.length),
        length: Math.max(1, channels[0]?.length ?? 1),
        sampleRate: rate,
      });
      channels.forEach((d, i) => b.copyToChannel(d as Float32Array<ArrayBuffer>, i));
      out.set(id, b);
      told?.(out.size, list.length);
    }),
  );
  return out;
}

/** A piece of a piece, ready to be played after the one before it. */
export type Part = {
  channels: [Float32Array<ArrayBuffer>, Float32Array<ArrayBuffer>];
  rate: number;
  /** The second it begins at, and how long the whole piece is going to be. */
  from: number;
  seconds: number;
};

const wholeOf = (p: Project, rate: number) => Math.ceil((projectSeconds(p) + TAIL) * rate);

/** Its stretches in their order, each fading into the next where they meet; `ahead` of them are being made at a time. */
async function* inOrder(
  p: Project,
  sounds: Sounds,
  rate: number,
  cuts: readonly number[],
  o: {
    tracks?: readonly string[];
    ahead: (i: number) => number;
    told: (i: number, part: number) => void;
  },
): AsyncGenerator<Part, void, void> {
  const s = 60 / p.bpm;
  const all = wholeOf(p, rate);
  const at = [...cuts.map((c) => Math.round(c * s * rate)), all];
  const jobs: ReturnType<typeof stretch>[] = [];
  let tail: Float32Array[] | null = null;
  for (let i = 0; i < cuts.length; i++) {
    for (let k = jobs.length; k < Math.min(cuts.length, i + o.ahead(i)); k++) {
      const to = cuts[k + 1] ?? p.beats;
      const job = stretch(p, sounds, rate, cuts[k] as number, to, o.tracks, (v) => o.told(k, v));
      job.catch(() => {}); // it is heard of when its turn comes
      jobs.push(job);
    }
    const { b, skip } = await (jobs[i] as (typeof jobs)[number]);
    const from = at[i] as number;
    const long = (at[i + 1] as number) - from;
    const sides = [0, 1].map((k) => b.getChannelData(k).subarray(skip));
    const channels = sides.map((y, k) => {
      const out = new Float32Array(long);
      out.set(y.subarray(0, long));
      const was = tail?.[k];
      if (was)
        for (let j = 0; j < Math.min(SEAM, was.length, long); j++)
          out[j] = (was[j] as number) * (1 - j / SEAM) + ((y[j] ?? 0) * j) / SEAM;
      return out;
    }) as Part["channels"];
    tail = sides.map((y) => y.slice(long, long + SEAM));
    yield { channels, rate, from: from / rate, seconds: all / rate };
  }
}

const onBar = (beats: number) => Math.round(beats / STEP) * STEP;

/**
 * The whole piece, or some of its tracks, as sound. Needs a browser's
 * `OfflineAudioContext`. A long piece is made in up to `atOnce` stretches at
 * the same time (each begins early, so its rooms are already full).
 */
export async function renderProject(
  p: Project,
  sounds: Sounds,
  o: {
    sampleRate?: number;
    progress?: (part: number) => void;
    tracks?: readonly string[];
    level?: number | null;
    atOnce?: number;
  } = {},
): Promise<AudioBuffer> {
  const rate = o.sampleRate ?? 44100;
  const n = Math.max(1, Math.min(o.atOnce ?? handsFree(), Math.floor(projectSeconds(p) / 25)));
  const cuts = [...new Set(Array.from({ length: n }, (_, i) => onBar((p.beats * i) / n)))];
  const done = cuts.map(() => 0);
  const b = new AudioBuffer({ numberOfChannels: 2, length: wholeOf(p, rate), sampleRate: rate });
  const told = (i: number, v: number) => {
    done[i] = v;
    o.progress?.(done.reduce((a, x) => a + x, 0) / done.length);
  };
  for await (const x of inOrder(p, sounds, rate, cuts, { tracks: o.tracks, ahead: () => n, told }))
    x.channels.forEach((d, k) => b.copyToChannel(d, k, Math.round(x.from * rate)));
  if (o.level !== null) even([b.getChannelData(0), b.getChannelData(1)], o.level ?? -14, 0.93);
  return b;
}

/** How many stretches this computer can well make at once. */
const handsFree = () => {
  const cores = typeof navigator === "undefined" ? 2 : navigator.hardwareConcurrency || 2;
  return Math.max(1, Math.min(4, Math.floor(cores / 2)));
};

/** Where most of a piece sounds together: the stretch of `beats` with the most in it. */
function fullest(p: Project, beats: number): number {
  const full = new Float32Array(Math.ceil(p.beats / STEP));
  for (const t of p.tracks)
    if (!t.mute)
      for (const c of t.clips)
        for (
          let k = Math.floor(c.at / STEP);
          k < Math.min(full.length, (c.at + c.beats) / STEP);
          k++
        )
          full[k] = (full[k] as number) + t.gain * (t.kit || t.role === "bass" ? 1.5 : 1);
  const n = Math.max(1, Math.round(beats / STEP));
  let best = 0;
  let most = -1;
  for (let k = 0; k + n <= full.length; k++) {
    const v = full.subarray(k, k + n).reduce((a, x) => a + x, 0);
    if (v > most * 1.001) [best, most] = [k * STEP, v];
  }
  return best;
}

/** How loud the loudest ten seconds are (their root mean square). */
function loudest(sides: readonly Float32Array[], rate: number): number {
  const seconds: number[] = [];
  for (const d of sides)
    for (let k = 0; k < Math.floor(d.length / rate); k++) {
      let q = 0;
      for (let i = k * rate; i < (k + 1) * rate; i++) q += (d[i] as number) ** 2;
      seconds[k] = (seconds[k] ?? 0) + q / (rate * sides.length);
    }
  const n = Math.min(10, seconds.length);
  let most = 0;
  for (let k = 0; k + n <= seconds.length; k++)
    most = Math.max(most, seconds.slice(k, k + n).reduce((a, q) => a + q, 0) / Math.max(1, n));
  return Math.sqrt(most);
}

/** A sound that must not go over the edge is bent in just before it. */
const bentIn = (x: number) => {
  const a = Math.abs(x);
  return a <= 0.8 ? x : Math.sign(x) * (0.8 + 0.15 * Math.tanh((a - 0.8) / 0.15));
};

/**
 * The whole piece as sound that can be played before it is finished. Its first
 * `first` seconds are made alone and handed over at once; the rest follows in
 * order while they sound. How loud it is going to be is not waited for either:
 * the fullest passage is listened to at a low rate, which costs a moment.
 */
export async function* renderAlong(
  p: Project,
  sounds: Sounds,
  o: {
    sampleRate?: number;
    /** Seconds of the first part, and of each one after it. */
    first?: number;
    each?: number;
    level?: number;
    atOnce?: number;
    /** How far the first part is, 0 to 1. */
    progress?: (part: number) => void;
  } = {},
): AsyncGenerator<Part, void, void> {
  const rate = o.sampleRate ?? 44100;
  const a_minute = p.bpm / 60;
  const cuts = [0];
  for (
    let b = onBar((o.first ?? 36) * a_minute);
    b < p.beats - 2 * STEP;
    b += onBar((o.each ?? 40) * a_minute)
  )
    cuts.push(b);
  const probe = Math.min(p.beats, onBar(20 * a_minute));
  const from = fullest(p, probe);
  const low = 11025;
  const heard = stretch(p, sounds, low, from, Math.min(p.beats, from + probe), undefined, () => {});
  // two at a time: the next one comes soon, and the computer has room for what plays meanwhile
  const most = o.atOnce ?? Math.min(2, handsFree());
  let by = 0;
  for await (const x of inOrder(p, sounds, rate, cuts, {
    ahead: (i) => (i ? most : 1), // the first one has the computer to itself
    told: (i, v) => {
      if (!i) o.progress?.(v);
    },
  })) {
    if (!by) {
      const { b, skip } = await heard;
      const there = [0, 1].map((k) => b.getChannelData(k).subarray(skip));
      const rms = Math.max(loudest(there, low), loudest(x.channels, rate));
      by = rms > 1e-6 ? Math.min(4, Math.pow(10, (o.level ?? -13) / 20) / rms) : 1;
    }
    for (const d of x.channels)
      for (let i = 0; i < d.length; i++) d[i] = bentIn((d[i] as number) * by);
    yield x;
  }
}
export type { Fx };
