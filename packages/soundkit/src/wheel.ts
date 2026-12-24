/**
 * A piece being made, seen as a record that turns: what each part sounds in a
 * few bars, with its loops rolled out; where a press on it puts a drum or a
 * note; and how full it is from beginning to end.
 *
 * What repeats is written once per section, so a hand that changes one round
 * would change nothing anywhere else. Nobody expects that who puts a drum into
 * a beat. So a hit or a note goes into every section where the part plays the
 * same thing, which is what a hand on a loop means; a section that plays
 * something else keeps it.
 */
import { DRUMS, type Drum } from "./beat.js";
import {
  LIMITS,
  freshId,
  withTrack,
  type Clip,
  type Project,
  type StudioTrack,
} from "./project.js";

export type Sounding = {
  /** Beats of the piece. */
  at: number;
  beats: number;
  /** 0 to 1. */
  loud: number;
  drum?: Drum;
  note?: number;
  /** A stretch of a sound: which one, and from which of its beats. */
  sound?: string;
  from?: number;
  reverse?: boolean;
};

/** Everything a part sounds between two beats of the piece, in order, loops rolled out. */
export function soundingIn(t: StudioTrack, from: number, to: number): Sounding[] {
  const out: Sounding[] = [];
  for (const c of t.clips) {
    const a = Math.max(from, c.at);
    const z = Math.min(to, c.at + c.beats);
    if (z - a < 1e-6) continue;
    if (c.kind === "sound") {
      out.push({
        at: a,
        beats: z - a,
        loud: Math.min(1, c.gain),
        sound: c.sound,
        from: c.from + (c.reverse ? c.at + c.beats - z : a - c.at),
        ...(c.reverse ? { reverse: true } : {}),
      });
      continue;
    }
    for (let base = c.at + Math.floor((a - c.at) / c.loop) * c.loop; base < z; base += c.loop)
      if (c.kind === "drums") {
        for (const h of c.hits) {
          const at = base + h.at;
          if (at >= a - 1e-6 && at < z - 1e-6)
            out.push({ at, beats: 0.25, loud: h.loud, drum: h.drum });
        }
      } else
        for (const n of c.notes) {
          const at = base + n.at;
          if (at >= a - 1e-6 && at < z - 1e-6)
            out.push({ at, beats: Math.min(n.beats, z - at), loud: n.loud, note: n.note });
        }
  }
  return out.sort((x, y) => x.at - y.at);
}

/** Which section a beat is in. */
export const sectionAt = (p: Project, at: number): number => {
  const i = p.sections.findIndex((s) => at >= s.at - 1e-6 && at < s.at + s.beats - 1e-6);
  return i < 0 ? p.sections.length - 1 : i;
};

type Loop = Extract<Clip, { kind: "drums" | "notes" }>;
/** A thing in a loop as far as "the same pattern" goes: on which sixteenth, and what. */
const signs = (c: Loop): Set<string> =>
  new Set(
    c.kind === "drums"
      ? c.hits.map((h) => `${Math.round(h.at * 4)} ${h.drum}`)
      : c.notes.map((n) => `${Math.round(n.at * 4)} ${n.note}`),
  );
/** 0 to 1: how much of two loops is the same. */
function alike(a: Loop, b: Loop): number {
  if (a.kind !== b.kind || Math.abs(a.loop - b.loop) > 1e-6) return 0;
  if (a === b) return 1;
  const [x, y] = [signs(a), signs(b)];
  let both = 0;
  for (const s of x) if (y.has(s)) both++;
  const all = x.size + y.size - both;
  return all ? both / all : 1;
}
/** So much alike, and a hand on the one means the other too. A thinner version of a beat is the same beat. */
const SAME = 0.35;

/** Where a new loop goes when nothing sounds there: the section, between what is left and right of it. */
function room(p: Project, t: StudioTrack, beat: number): { at: number; beats: number } {
  const s = p.sections[sectionAt(p, beat)] ?? { at: 0, beats: p.beats };
  let from = s.at;
  let to = s.at + s.beats;
  for (const c of t.clips) {
    if (c.at + c.beats <= beat + 1e-6) from = Math.max(from, c.at + c.beats);
    if (c.at > beat) to = Math.min(to, c.at);
  }
  return { at: from, beats: Math.max(p.metre, to - from) };
}

export type Put = {
  project: Project;
  /** It is there now; `false`: it was, and is gone. */
  on: boolean;
};

/** Change the loop under a beat, and every loop of the part that is the same. */
function change(
  p: Project,
  id: string,
  beat: number,
  kind: Loop["kind"],
  by: (c: Loop, at: number) => { clip: Loop; on: boolean },
): Put | null {
  const t = p.tracks.find((x) => x.id === id);
  if (!t || (kind === "drums" ? !t.kit : !t.instrument)) return null;
  let here = t.clips.find(
    (c): c is Loop => c.kind === kind && beat >= c.at - 1e-6 && beat < c.at + c.beats - 1e-6,
  );
  let clips = t.clips;
  if (!here) {
    if (t.clips.length >= LIMITS.clips) return null;
    const r = room(p, t, beat);
    here = {
      id: freshId("c"),
      ...r,
      loop: Math.min(p.metre * 4, r.beats),
      ...(kind === "drums" ? { kind, hits: [] } : { kind, notes: [] }),
    } as Loop;
    clips = [...t.clips, here];
  }
  const at = (((beat - here.at) % here.loop) + here.loop) % here.loop;
  const first = by(here, at);
  const own = here;
  return {
    on: first.on,
    project: withTrack(p, id, (x) => ({
      ...x,
      // a part somebody plays in is a part they want to hear
      mute: first.on ? false : x.mute,
      clips: clips
        .map((c) => {
          if (c === own) return first.clip;
          if (c.kind === "sound" || alike(own, c) < SAME) return c;
          const next = by(c, at);
          // the others follow the hand: put there what it put, take away what it took
          return next.on === first.on ? next.clip : c;
        })
        // a loop with nothing in it is no loop
        .filter((c) =>
          c.kind === "drums" ? c.hits.length : c.kind === "notes" ? c.notes.length : 1,
        ),
    })),
  };
}

const near = (a: number, b: number, loop: number, within: number) => {
  const d = Math.abs(a - b);
  return Math.min(d, loop - d) < within;
};

/** Put a drum where a hand pressed, on the nearest step, or take away the one that is there. */
export function withHit(
  p: Project,
  track: string,
  beat: number,
  drum: Drum,
  o: { grid?: number; loud?: number } = {},
): Put | null {
  const grid = o.grid ?? 0.25;
  if (!DRUMS.includes(drum) || beat < 0 || beat >= p.beats) return null;
  return change(p, track, beat, "drums", (c, at) => {
    if (c.kind !== "drums") return { clip: c, on: false };
    const step = (Math.round(at / grid) * grid) % c.loop;
    const rest = c.hits.filter((h) => h.drum !== drum || !near(h.at, step, c.loop, grid / 2));
    if (rest.length < c.hits.length) return { clip: { ...c, hits: rest }, on: false };
    const hits = [...c.hits, { drum, at: step, loud: o.loud ?? 0.85 }];
    return { clip: { ...c, hits: hits.sort((x, y) => x.at - y.at) }, on: true };
  });
}

/** The same for a note. One that sounds there at the same height goes; other notes stay beside it. */
export function withNote(
  p: Project,
  track: string,
  beat: number,
  note: number,
  o: { grid?: number; beats?: number; loud?: number } = {},
): Put | null {
  const grid = o.grid ?? 0.5;
  if (note < 12 || note > 120 || beat < 0 || beat >= p.beats) return null;
  return change(p, track, beat, "notes", (c, at) => {
    if (c.kind !== "notes") return { clip: c, on: false };
    const step = (Math.round(at / grid) * grid) % c.loop;
    const under = (n: { at: number; beats: number; note: number }) =>
      n.note === note &&
      (near(n.at, step, c.loop, grid / 2) || (at >= n.at - 1e-6 && at < n.at + n.beats));
    const rest = c.notes.filter((n) => !under(n));
    if (rest.length < c.notes.length) return { clip: { ...c, notes: rest }, on: false };
    const beats = Math.min(o.beats ?? grid, c.loop - step);
    const notes = [...c.notes, { at: step, beats, note, loud: o.loud ?? 0.75 }];
    return { clip: { ...c, notes: notes.sort((x, y) => x.at - y.at) }, on: true };
  });
}

/** How much is going on along the piece, 0 to 1, in so many steps: drawn, it shows where it breaks and where it opens. */
export function fullness(p: Project, steps = 96): number[] {
  const weigh: Partial<Record<StudioTrack["role"], number>> = {
    drums: 1.6,
    bass: 1.2,
    noise: 0.15,
  };
  const solo = p.tracks.some((t) => t.solo);
  const out = Array.from({ length: steps }, (_, i) => {
    const from = (i / steps) * p.beats;
    const to = ((i + 1) / steps) * p.beats;
    let sum = 0;
    for (const t of p.tracks) {
      if (t.mute || (solo && !t.solo)) continue;
      let part = 0;
      for (const c of t.clips)
        part += Math.max(0, Math.min(to, c.at + c.beats) - Math.max(from, c.at)) / (to - from);
      sum += Math.min(1, part) * Math.min(1.2, t.gain) * (weigh[t.role] ?? 1);
    }
    return sum;
  });
  const top = Math.max(1e-6, ...out);
  return out.map((v) => v / top);
}
