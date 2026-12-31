/**
 * What a recording measures like: numbers an analysis tool wrote, once, for the
 * hosted file. They live apart from the catalogue because a machine makes them
 * and a person makes the catalogue; `withSound` joins the two.
 */
import type { Catalogue, Track } from "./catalogue.js";
import { LOCKS } from "./fit.js";

export type Sound = {
  /** The drums of its bar as they were heard, 48 characters (`barbeat.ts`). Only where it is counted in four and has a beat. */
  bar?: string;
  /** 0–1 within the catalogue: how much happens (attacks). */
  motion: number;
  /** 0–1 within the catalogue: dull to brilliant. */
  bright: number;
  /** 0–1 within the catalogue: even to wide in loudness. */
  range: number;
  /** The colour of the sound: numbers with mean 0 and spread 1 over the catalogue. */
  timbre: number[];
  /**
   * What a music model heard, as a few whole numbers (-127 to 127) on axes that
   * are the same for the whole catalogue. When both pieces have it, it decides
   * how alike they are: it knows a genre and an instrument, `timbre` does not.
   */
  ear?: number[];
  /** The key of all of it, where a score says so or it is clear to the ear (`clearKey`). */
  key?: string;
  /** The key it begins in and the key it ends in, when clear: what a seam is judged by. */
  keyIn?: string;
  keyOut?: string;
  /** Its first and its last 20 seconds as twelve notes, C to B, each 0–99: what a seam is heard by. */
  notesIn?: number[];
  notesOut?: number[];
  /** How loud it begins and ends, in dB against its usual level. */
  enters?: number;
  leaves?: number;
  /** Beats per minute, only when there is a steady beat. */
  bpm?: number;
  /** As fast as somebody plays it, in beats a minute: only where every beat is surely known, so that it can be drawn along another one (`Heard.sure`). */
  tempo?: number;
  /** 0–1: from 0.6 on it runs on a machine's grid, and another recording can be locked to it (`Heard.steady`). */
  steady?: number;
  /** Three beats to a bar; left out where it is four. */
  metre?: 3;
  /** All of its notes as twelve strengths, C to B, each 0–99: what it fits on top of. */
  notes?: number[];
  /** 0–1: how much of it is notes; the rest is drums and noise. */
  tonal?: number;
  /** 0–1: how hard it strikes, from a held chord to drums. */
  punch?: number;
  /** How far its strokes rise, in dB: under 7 nothing in it can be heard falling out of time (`Heard.hard`). */
  hard?: number;
  /** How far its sounds stand out from what was before, in dB: about once a minute, and at the worst moment (`suddenOf`). */
  sudden?: [minute: number, worst: number];
  /** 0–1: how much bass it has. */
  low?: number;
  /** 0–1: how much of it is drums (`drumShare`); `hasDrums` says whether that is enough to take them out. */
  drums?: number;
  /** Seconds at which the music has properly begun, and at which it starts to leave. */
  from: number;
  to: number;
  /** The outline of the loudness, "a" (silent) to "z" (loudest). */
  wave?: string;
};

export type Sounds = Record<string, Sound>;

/** The key a piece is in, as far as anybody knows: as the catalogue has it, as all of it sounds, or as it begins. */
export const keyOfTrack = (
  t: { key?: string | undefined; sound?: Sound | undefined } | null | undefined,
): string | null => t?.key ?? t?.sound?.key ?? t?.sound?.keyIn ?? null;

/**
 * Has it drums that can be taken out, or left alone (split.ts)? What runs on a
 * machine's grid needs less of them to be sure; where nothing keeps time, hard
 * strokes are more likely a zither's.
 */
export const hasDrums = (s: Pick<Sound, "drums" | "steady"> | null | undefined): boolean =>
  (s?.drums ?? 0) >= ((s?.steady ?? 0) >= LOCKS ? 0.12 : 0.35);

/** So much of a recording is a beat that another one can be given: its drums, where it is known when they fall. 0 where there is none. */
export const beatIn = (s: Pick<Sound, "drums" | "steady" | "tempo"> | null | undefined): number =>
  hasDrums(s) && ((s?.steady ?? 0) >= LOCKS || s?.tempo) ? (s?.drums ?? 0) : 0;

/** The catalogue with each track's measurements on it. A track without any stays as it is. */
export function withSound(cat: Catalogue, sounds: Sounds): Catalogue {
  return {
    ...cat,
    tracks: cat.tracks.map((t) => (sounds[t.id] ? { ...t, sound: sounds[t.id] } : t)),
  };
}

/** How different two recordings sound, 0–1: colour most, then motion, brightness and range. Null when either is unmeasured. */
export function soundDistance(a: Track, b: Track): number | null {
  const x = a.sound;
  const y = b.sound;
  if (!x || !y) return null;
  if (x.ear?.length && x.ear.length === y.ear?.length) {
    let far = 0;
    for (let i = 0; i < x.ear.length; i++)
      far += ((x.ear[i] as number) - (y.ear[i] as number)) ** 2;
    // two random pieces are about 140 apart; so scaled, "far" stays as rare as it is below
    return Math.min(1, Math.sqrt(far) / 320);
  }
  const n = Math.min(x.timbre.length, y.timbre.length);
  let sum = 0;
  for (let i = 0; i < n; i++) sum += ((x.timbre[i] as number) - (y.timbre[i] as number)) ** 2;
  // two random pieces differ by about sqrt(2) per number; twice that is as far as it matters
  const colour = n ? Math.min(1, Math.sqrt(sum / n) / 2.8) : 0.5;
  return (
    0.5 * colour +
    0.25 * Math.abs(x.motion - y.motion) +
    0.15 * Math.abs(x.bright - y.bright) +
    0.1 * Math.abs(x.range - y.range)
  );
}

/** How awake a piece is, 0 (still) to 1 (stirring): what the arc of a set is drawn with. 0.5 when unmeasured. */
export function energyOf(t: Track): number {
  const s = t.sound;
  return s ? 0.55 * s.motion + 0.25 * s.bright + 0.2 * s.range : 0.5;
}

/** `wave` as numbers 0–1, for drawing. */
export function waveOf(s: Pick<Sound, "wave">): number[] {
  return [...(s.wave ?? "")].map((c) => (c.charCodeAt(0) - 97) / 25);
}
