/**
 * Writing the parts of a piece: drums, bass, chords and a tune over a harmony, the
 * way a manner plays them.
 */
import { DRUMS, GROOVES, grooveBass, grooveHit, type Groove } from "./beat.js";
import { figure, isFigure, isLine, line, type Span } from "./hands.js";
import { voiced, type Harmony } from "./harmony.js";
import type { Heard } from "./hear.js";
import { seeded } from "./order.js";
import {
  PLAIN,
  freshId,
  type Clip,
  type Fx,
  type Hit,
  type Knob,
  type Recipe,
  type Role,
  type StudioNote,
  type StudioTrack,
} from "./project.js";
import { STYLES, type Style } from "./styles.js";

export const chanceFrom = (seed: number) => {
  let i = 0;
  return () => seeded(Math.imul(seed + 17, 2654435761) + i++ * 7919);
};
const fxOf = (x: Partial<Fx>): Fx => {
  const out = { ...PLAIN };
  for (const k of Object.keys(PLAIN) as Knob[]) if (x[k] !== undefined) out[k] = x[k] as number;
  return out;
};

/** Parts of a piece that are not as its manner has them. */
export type Retake = {
  /** Played as another manner plays them: `{ drums: "jungle", bass: "dub techno" }`. */
  parts?: Partial<Record<Role, string>>;
  /** Other notes or hits over the same harmony, counted up. For "original", another passage of the recording. */
  turns?: Partial<Record<Role, number>>;
  /** Parts that play all along, wherever the form would have them: one that was asked for wants to be heard. */
  wide?: readonly Role[];
};

export type RemixOptions = {
  heard: Heard;
  style: string;
  seed: number;
  /** The recording's id and words for it. */
  source: { id: string; title: string; credits: string[] };
  /** About how long, in seconds. */
  seconds?: number;
  /** A second recording to play over it. */
  over?: { heard: Heard; source: { id: string; title: string; credits: string[] } };
  /** Semitones it is moved by; else the manner and the seed decide. 0 keeps it in the key of its recording, to be heard beside it. */
  shift?: number;
} & Retake;

/** A manner with some of its parts from others. */
export function mannerOf(style: string, parts: Retake["parts"] = {}): Style {
  const own = STYLES[style];
  if (!own) throw new Error(`no style called ${style}`);
  const of = (r: Role): Style => STYLES[parts[r] ?? style] ?? own;
  const { grooves, kit, drums, swing, loose } = of("drums");
  return {
    ...own,
    ...{ grooves, kit, drums, swing, loose },
    original: of("original").original,
    cloud: of("cloud").cloud,
    bass: of("bass").bass,
    chords: of("chords").chords,
    lead: of("lead").lead,
    noise: of("noise").noise,
  };
}

/** How a groove runs over a tempo: as it is, twice as fast, or half; and how far out of its range that still is, in octaves. */
export function paceOf(g: Groove, bpm: number): { pace: 0.5 | 1 | 2; off: number } {
  let best: { pace: 0.5 | 1 | 2; off: number } = { pace: 1, off: Infinity };
  for (const pace of [1, 2, 0.5] as const) {
    const x = bpm * pace;
    const off = Math.max(0, Math.log2(g.range[0] / x), Math.log2(x / g.range[1]));
    if (off < best.off - 1e-9) best = { pace, off };
  }
  return best;
}
/** The groove of a manner that takes a tempo best. */
export function grooveAt(
  style: string,
  bpm: number,
): { groove: Groove; pace: 0.5 | 1 | 2; off: number } | null {
  return (
    (STYLES[style]?.grooves ?? [])
      .map((n) => GROOVES[n] as Groove)
      .map((groove) => ({ groove, ...paceOf(groove, bpm) }))
      .sort((a, b) => a.off - b.off)[0] ?? null
  );
}
/** The step of a two-bar pattern on step `g` of a loop, in bars of `metre`: each bar begins where a bar of the pattern does. */
const patternStep = (g: number, metre: number) =>
  ((Math.floor(g / (metre * 4)) % 2) * 16 + (g % (metre * 4))) % 32;

export type Playing = {
  st: Style;
  metre: number;
  bpm: number;
  groove: Groove | null;
  pace: 0.5 | 1 | 2;
  chance: () => number;
  seed: number;
  /** The classes of the key, for hands that go along a scale. */
  scale: readonly number[];
};

/** Puts parts into a piece, marked with their manner and their take where these are not the piece's own. */
export const layer =
  (tracks: StudioTrack[], style: string, take: Retake) =>
  (
    id: string,
    name: string,
    role: Role,
    clips: Clip[],
    x: Partial<Fx> & { gain: number },
    more: Partial<StudioTrack> = {},
  ) => {
    if (!clips.length) return;
    const as = take.parts?.[role];
    const turn = take.turns?.[role];
    tracks.push({
      id,
      name,
      role,
      gain: x.gain,
      made: x.gain,
      pan: 0,
      mute: false,
      solo: false,
      fx: fxOf(x),
      clips,
      ...more,
      ...(as && as !== style ? { as } : {}),
      ...(turn ? { turn } : {}),
      ...(take.wide?.includes(role) ? { wide: true } : {}),
    });
  };

/** Crackle, hiss or rain under a whole piece: the sound, and where it lies. */
export function noiseUnder(st: Style, beats: number, bpm: number, seed: number) {
  if (!st.noise) return null;
  const sound: Recipe = {
    name: st.noise,
    source: "",
    semitones: 0,
    make: "noise",
    kind: st.noise,
    seconds: 12,
    seed,
  };
  const clips: Clip[] = [];
  for (let at = 0; at < beats - 0.01;) {
    const len = Math.min(beats - at, (12 * bpm) / 60 - 0.5);
    clips.push({
      id: freshId("c"),
      kind: "sound",
      sound: "noise",
      at,
      beats: len,
      from: 0,
      gain: 1,
      in: at ? 0.25 : 2,
      out: beats - at - len < 0.01 ? 4 : 0.25,
    });
    at += len;
  }
  return {
    sound,
    clips,
    name: { crackle: "Crackle", hiss: "Tape hiss", rain: "Rain" }[st.noise],
  };
}

/**
 * Four bars of drums: 1 thin, 2 as the groove has it, 3 with more in the gaps. A groove
 * at another pace swings here; at its own the grid of the piece does it.
 */
export function drumLoop(by: Playing, level: 1 | 2 | 3): Hit[] | null {
  const { st, metre, bpm, groove, pace, chance } = by;
  if (!groove) return null;
  const hits: Hit[] = [];
  const lean = () => ((chance() - 0.35) * st.loose * bpm) / 60000;
  const steps = metre * 4 * pace; // in a bar of the piece
  for (let bar = 0; bar < 4; bar++)
    for (let k = 0; k < steps; k++)
      for (const drum of DRUMS) {
        const s = (bar * steps + k) % (metre * 4);
        let v = grooveHit(groove, drum, patternStep(bar * steps + k, metre));
        const backbone = drum === "kick" || drum === "snare" || drum === "clap";
        if (
          level === 1 &&
          !(drum === "hat" || drum === "kick" || drum === "rim" || drum === "ride")
        )
          v = 0;
        if (level === 1 && drum === "kick" && st.form !== "club" && s % 4) v = 0;
        if (level === 3 && !v && drum === "hat" && s % 2 && chance() < 0.4) v = 0.3;
        if (level === 3 && !v && drum === "rim" && s % 4 === 3 && chance() < 0.3) v = 0.4;
        // the last bar of four turns round
        if (level > 1 && bar === 3 && k >= steps - 4 * pace) {
          if (drum === "snare" && chance() < 0.45) v = Math.max(v, 0.35 + 0.15 * (s % 4));
          if (drum === "open" && k === steps - 2) v = 0.6;
        }
        if (!v) continue;
        const swings = pace !== 1 && k % 2 ? ((groove.swing - 0.5) * 2) / (4 * pace) : 0;
        const at = bar * metre + k / (4 * pace) + swings + (backbone && s % 4 === 0 ? 0 : lean());
        hits.push({
          drum,
          at: Math.max(0, at),
          loud: Math.min(1, Math.max(0.08, v * (0.86 + chance() * 0.2))),
        });
      }
  return hits.sort((a, b) => a.at - b.at);
}

/** The bass of a harmony, in the octave from `deep` up: 31–42 where nothing else is said. */
const deepest = (c: Harmony, deep = 31): number => deep + ((((c.root - deep) % 12) + 12) % 12);

/** Bass, chords and a tune over a harmony, the way a manner plays them. `barBeats` is how long one harmony lasts. */
export function writtenOver(chords: Harmony[], barBeats: number, by: Playing, idea: Motif) {
  const { st, metre, bpm, groove, pace, chance, seed } = by;
  const len = chords.length * barBeats;
  const hands = voiced(chords, st.chords?.middle ?? (st.chords?.play === "stab" ? 57 : 61));
  const bass: StudioNote[] = [];
  const chordNotes: StudioNote[] = [];
  const lead: StudioNote[] = [];
  const bars = Math.max(1, Math.round(len / metre));
  for (let bar = 0; bar < bars; bar++) {
    const at = bar * metre;
    const i = Math.min(chords.length - 1, Math.floor(at / barBeats + 1e-6));
    const c = chords[i] as Harmony;
    const fresh = !bar || i !== Math.floor((at - metre) / barBeats + 1e-6);
    const root = deepest(c, st.bass?.deep);
    // without drums there is no groove to follow
    const how = st.bass?.how === "groove" && !groove ? "long" : st.bass?.how;
    if (how === "long") {
      if (fresh)
        bass.push({ at, beats: Math.min(barBeats, len - at) - 0.1, note: root, loud: 0.85 });
      else if (chance() < 0.35)
        bass.push({
          at: at + metre - 1,
          beats: 0.9,
          note: root + (chance() < 0.5 ? 12 : 7),
          loud: 0.55,
        });
    } else if (how === "pulse")
      for (let x = 0; x < metre * 2; x++)
        bass.push({
          at: at + x / 2,
          beats: 0.42,
          note: root + (x % 8 === 7 || x % 4 === 3 ? 12 : 0),
          loud: x % 2 ? 0.62 : 0.85,
        });
    else if (how === "offbeat")
      for (let x = 0; x < metre; x++)
        bass.push({
          at: at + x + 0.5,
          beats: 0.4,
          note: root,
          loud: x === metre - 1 ? 0.65 : 0.85,
        });
    else if (how === "groove" && groove)
      for (let s = 0; s < metre * 4 * pace; s++) {
        const hit = grooveBass(groove, patternStep(bar * metre * 4 * pace + s, metre));
        if (!hit) continue;
        // the fifth only where it belongs to the harmony
        const up = hit.semitones === 7 && !c.tones.includes((c.root + 7) % 12) ? 12 : hit.semitones;
        bass.push({
          at: at + s / (4 * pace),
          beats: Math.min(hit.steps / (4 * pace), metre - s / (4 * pace)) * 0.94,
          note: root + up,
          loud: 0.85,
        });
      }
    const hand = hands[i] as number[];
    const ch = st.chords?.how;
    if ((ch === "held" || ch === "swell") && fresh)
      for (const n of hand)
        chordNotes.push({
          at,
          beats: Math.min(barBeats, len - at) + (ch === "swell" ? 0 : 0.25),
          note: n,
          loud: 0.6,
        });
    else if (ch === "stabs") {
      const where =
        metre === 3
          ? [0.5, 1.75]
          : ([[0.75, 2.5], [1.5, 3.25], [0.5, 1.5, 3.75], [1.75]][(seed + bar) % 4] as number[]);
      for (const x of where)
        for (const n of hand) chordNotes.push({ at: at + x, beats: 0.4, note: n, loud: 0.62 });
    } else if (ch === "arp")
      for (let x = 0; x < metre * 4; x++)
        chordNotes.push({
          at: at + x / 4,
          beats: 0.22,
          note: (hand[x % hand.length] as number) + (x % 8 >= 4 ? 12 : 0),
          loud: x % 4 ? 0.45 : 0.62,
        });
  }
  // what hands play goes from harmony to harmony, also where that changes within a bar
  const [ch, low] = [st.chords?.how, st.bass?.how];
  const long = Math.min(metre, barBeats);
  if (isFigure(ch) || isLine(low))
    for (let nth = 0; nth * long < len - 1e-6; nth++) {
      const at = nth * long;
      const i = Math.min(chords.length - 1, Math.floor(at / barBeats + 1e-6));
      const c = chords[i] as Harmony;
      const after = chords[
        Math.min(chords.length - 1, Math.floor((at + long) / barBeats + 1e-6))
      ] as Harmony;
      const span: Span = {
        beats: long,
        root: deepest(c, st.bass?.deep),
        next: deepest(after, st.bass?.deep),
        hand: hands[i] as number[],
        tones: c.tones,
        scale: by.scale,
        fresh: !nth || i !== Math.floor((at - long) / barBeats + 1e-6),
        nth,
        beat: 60 / bpm,
        chance,
      };
      const into =
        (list: StudioNote[]) => (x: number, beats: number, note: number, loud: number) => {
          if (at + x < len) list.push({ at: at + x, beats: Math.max(0.05, beats), note, loud });
        };
      if (isFigure(ch)) figure(ch, span, into(chordNotes));
      if (isLine(low)) line(low, span, into(bass));
    }
  // the tune answers the recording: its idea, on the notes that sound there
  const ladder = (c: Harmony) => {
    const l: number[] = [];
    for (let n = 60; n <= 86; n++) if (c.tones.includes(n % 12)) l.push(n);
    return l;
  };
  for (let two = 0; two * 2 < bars; two++) {
    if (two % 4 === 3 && chance() < 0.6) continue; // room to breathe
    for (const m of idea) {
      const at = two * metre * 2 + m.at * (metre / 4);
      if (at >= len) continue;
      const l = ladder(chords[Math.min(chords.length - 1, Math.floor(at / barBeats))] as Harmony);
      const n =
        l[
          Math.min(
            l.length - 1,
            Math.max(0, Math.floor(l.length / 2) + m.step + (two % 2 ? m.turn : 0)),
          )
        ];
      if (n)
        lead.push({
          at,
          beats: Math.min(m.beats, len - at),
          note: n,
          loud: 0.55 + chance() * 0.25,
        });
    }
  }
  return { len, bass, chords: chordNotes, lead };
}
export type Motif = ReturnType<typeof motif>;

export function motif(chance: () => number, busy: number) {
  const slots = [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 5.5, 6, 6.5, 7];
  const list: { at: number; beats: number; step: number; turn: number }[] = [];
  let step = Math.floor(chance() * 3) - 1;
  for (const at of slots) {
    if (at && chance() > busy * (at % 1 ? 0.5 : 0.9)) continue;
    if (!at && chance() < 0.3) continue;
    list.push({ at, beats: 0.5, step, turn: chance() < 0.4 ? 1 : 0 });
    step += chance() < 0.7 ? (chance() < 0.5 ? 1 : -1) : chance() < 0.5 ? 2 : -2;
    step = Math.max(-3, Math.min(4, step));
  }
  if (!list.length) list.push({ at: 0, beats: 2, step: 0, turn: 1 });
  list.forEach((m, i) => (m.beats = Math.min(3, ((list[i + 1]?.at ?? 8) - m.at) * 0.95)));
  return list;
}

/**
 * The tempo of a manner nearest to that of a recording, so that it is stretched as
 * little as can be, and how many of its beats one of the recording's lasts.
 */
export function tempoNear(
  bpm: number,
  [slow, fast]: readonly [number, number],
  chance: () => number,
): { bpm: number; per: number } {
  let out = { bpm: slow + (fast - slow) * (0.3 + chance() * 0.4), per: 1 };
  let least = Infinity;
  for (const k of [0.5, 1, 2, 4]) {
    const near = Math.min(fast, Math.max(slow, bpm * k));
    const bend =
      Math.abs(Math.log2(near / (bpm * k))) + (k === 4 ? 0.35 : 0) + (k === 0.5 ? 0.3 : 0);
    if (bend < least) {
      least = bend;
      out = { bpm: near, per: k };
    }
  }
  return { ...out, bpm: Math.round(out.bpm * 2) / 2 };
}
