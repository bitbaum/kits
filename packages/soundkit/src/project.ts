/**
 * A piece being made: tracks, clips, notes, drums, effects and their moves, as
 * plain data. A remix from one sentence and a session built by hand are the
 * same thing, so whatever a sentence made can be opened and changed.
 *
 * Every change gives a new project and leaves the old one alone: that is the
 * whole of undo. The sounds are not in here. Each has a recipe (which seconds of
 * which recording, at which pitch), so a project is small, and it follows when
 * the tempo or the key is changed.
 */
import { DRUMS, type Drum } from "./beat.js";
import type { Played } from "./played.js";
import { STYLES } from "./styles.js";

export type StudioNote = { at: number; beats: number; note: number; loud: number };
export type Hit = { drum: Drum; at: number; loud: number };

/** What each strip can do to its sound; all 0 to 1 except `tone` (-1 dull, 1 thin). */
export const KNOBS = [
  "cut",
  "tone",
  "drive",
  "crush",
  "wow",
  "chorus",
  "echo",
  "space",
  "duck",
] as const;
export type Knob = (typeof KNOBS)[number];
export type Fx = Record<Knob, number>;
export const PLAIN: Fx = {
  cut: 0,
  tone: 0,
  drive: 0,
  crush: 0,
  wow: 0,
  chorus: 0,
  echo: 0,
  space: 0,
  duck: 0,
};

export const INSTRUMENTS = [
  "felt",
  "keys",
  "bell",
  "glass",
  "pluck",
  "reed",
  "tape pad",
  "warm pad",
  "choir",
  "strings",
  "stab",
  "lead",
  "sub",
  "round bass",
  "saw bass",
  "growl",
  "wobble",
  // these are played by hand: see played.ts
  "piano",
  "harpsichord",
  "music box",
  "harp",
  "guitar",
  "double bass",
  "violin",
  "organ",
  "accordion",
] as const;
export type Instrument = (typeof INSTRUMENTS)[number];
export const KITS = [
  "dust",
  "round",
  "punch",
  "break",
  "tight",
  "wood",
  "brush",
  "glitch",
] as const;
export type Kit = (typeof KITS)[number];

export type Clip = { id: string; at: number; beats: number } & (
  | {
      kind: "sound";
      sound: string;
      /** Beats into the sound where it begins. */
      from: number;
      gain: number;
      reverse?: boolean;
      /** Fades, in beats. */
      in: number;
      out: number;
    }
  | { kind: "notes"; loop: number; notes: StudioNote[] }
  | { kind: "drums"; loop: number; hits: Hit[] }
);
export type SoundClip = Extract<Clip, { kind: "sound" }>;

export type Role = "original" | "cloud" | "drums" | "bass" | "chords" | "lead" | "noise" | "mine";
export type Move = { at: number; to: number };
export type StudioTrack = {
  id: string;
  name: string;
  role: Role;
  gain: number;
  pan: number;
  mute: boolean;
  solo: boolean;
  instrument?: Instrument;
  kit?: Kit;
  fx: Fx;
  clips: Clip[];
  /** Knobs that move by themselves: straight lines from point to point. */
  moves?: Partial<Record<Knob | "gain", Move[]>>;
  /** The manner it is played in, where that is not the piece's own. */
  as?: string;
  /** Which take of it this is, counted up from the first. */
  turn?: number;
  /** How loud it was made. What `gain` differs from it is what a hand did. */
  made?: number;
  /** It plays all along, wherever the form of the piece would have it. */
  wide?: true;
};

/** How a sound is made from a recording. Everything musical is in beats, so it survives a change of tempo. */
export type Recipe = { name: string; source: string; semitones: number } & (
  | {
      make: "loop";
      /** Source seconds of evenly spaced points. */ marks: number[];
      /** Beats from one to the next. */ per: number;
    }
  | { make: "cloud"; from: number; to: number; beats: number; seed: number }
  | { make: "take"; /** As recorded, from this second. */ from: number; seconds: number }
  | { make: "noise"; kind: "crackle" | "hiss" | "rain"; seconds: number; seed: number }
  /** One note of an instrument somebody plays. It is not in a project: the stage asks for what the notes need. */
  | { make: "note"; play: Played; note: number }
);

export type Section = { name: string; at: number; beats: number };
export type Project = {
  v: 1;
  name: string;
  seed: number;
  bpm: number;
  swing: number;
  /** Beats to a bar. */
  metre: 3 | 4;
  beats: number;
  key: string;
  style: string | null;
  /** The piece it was made from. */
  from: string | null;
  /** The feeling it was made from, when it was not made from a piece. */
  feeling?: string;
  /** The ids of the recordings it moves like, where it was written after some (`compose`, `after`). */
  after?: string[];
  sections: Section[];
  sounds: Record<string, Recipe>;
  tracks: StudioTrack[];
  master: { drive: number; tone: number; wow: number; space: number; echo: number; gain: number };
  /** The whole of it bent by one point: x dark to bright, y dirt to dream, -1 to 1. See `bent`. */
  bend?: { x: number; y: number };
  /** Who has to be named, and how it may be passed on. */
  credits: string[];
};

export const LIMITS = { tracks: 32, clips: 1200, notes: 6000, beats: 4096, seconds: 1200 } as const;

export const projectSeconds = (p: Pick<Project, "beats" | "bpm">): number => (p.beats * 60) / p.bpm;

/** Everything wrong with a project that came from a file, a link or a model; empty when it can be played. */
export function checkProject(p: Project): string[] {
  const out: string[] = [];
  const say = (ok: boolean, what: string) => {
    if (!ok) out.push(what);
  };
  const within = (v: unknown, lo: number, hi: number) =>
    typeof v === "number" && v >= lo && v <= hi;
  try {
    say(p.v === 1, "not a project of this version");
    say(within(p.bpm, 40, 220), "bpm must be 40 to 220");
    say(within(p.swing, 0.5, 0.75), "swing must be 0.5 to 0.75");
    say(p.metre === 3 || p.metre === 4, "metre must be 3 or 4");
    say(within(p.beats, 1, LIMITS.beats) && projectSeconds(p) <= LIMITS.seconds, "too long");
    say(p.tracks.length <= LIMITS.tracks, `more than ${LIMITS.tracks} tracks`);
    say(new Set(p.tracks.map((t) => t.id)).size === p.tracks.length, "two tracks with one id");
    say(!p.bend || (within(p.bend.x, -1, 1) && within(p.bend.y, -1, 1)), "bent out of bounds");
    say(
      !p.after ||
        (p.after.length <= 32 && p.after.every((x) => typeof x === "string" && x.length < 200)),
      "written after too much",
    );
    for (const [id, r] of Object.entries(p.sounds)) {
      say(within(r.semitones, -24, 24), `sound ${id}: pitch out of bounds`);
      if (r.make === "loop")
        say(
          r.marks.length >= 2 &&
            r.marks.length <= 512 &&
            r.per > 0 &&
            r.marks.every((m, i) => m >= 0 && (!i || m > (r.marks[i - 1] as number))),
          `sound ${id}: its marks must rise`,
        );
      else if (r.make === "cloud")
        say(r.to > r.from && within(r.beats, 0.1, 512), `sound ${id}: out of bounds`);
      else if (r.make === "note") say(false, `sound ${id}: a note is no sound of a piece`);
      else say(within(r.seconds, 0.01, LIMITS.seconds), `sound ${id}: out of bounds`);
    }
    let clips = 0;
    let notes = 0;
    for (const t of p.tracks) {
      say(within(t.gain, 0, 2) && within(t.pan, -1, 1), `${t.name}: gain or side out of bounds`);
      say(
        KNOBS.every((k) => within(t.fx[k], k === "tone" ? -1 : 0, 1)),
        `${t.name}: a knob out of bounds`,
      );
      say(
        !t.instrument || INSTRUMENTS.includes(t.instrument),
        `no instrument called ${t.instrument}`,
      );
      say(!t.kit || KITS.includes(t.kit), `no kit called ${t.kit}`);
      say(!t.as || Object.hasOwn(STYLES, t.as), `no manner called ${t.as}`);
      say(t.turn === undefined || within(t.turn, 0, 1e6), `${t.name}: which take?`);
      clips += t.clips.length;
      for (const c of t.clips) {
        say(
          within(c.at, 0, LIMITS.beats) && within(c.beats, 0.01, LIMITS.beats),
          `${t.name}: a clip out of bounds`,
        );
        if (c.kind === "sound")
          say(
            Object.hasOwn(p.sounds, c.sound) && within(c.gain, 0, 4),
            `${t.name}: a clip without its sound`,
          );
        else {
          say(within(c.loop, 0.25, LIMITS.beats), `${t.name}: a loop out of bounds`);
          if (c.kind === "notes") {
            notes += c.notes.length;
            say(
              c.notes.every(
                (n) =>
                  within(n.at, 0, c.loop) &&
                  within(n.beats, 0.01, 256) &&
                  within(n.note, 12, 120) &&
                  within(n.loud, 0, 1),
              ),
              `${t.name}: a note out of bounds`,
            );
          } else {
            notes += c.hits.length;
            say(
              c.hits.every(
                (h) => DRUMS.includes(h.drum) && within(h.at, 0, c.loop) && within(h.loud, 0, 1),
              ),
              `${t.name}: a hit out of bounds`,
            );
          }
        }
      }
    }
    say(clips <= LIMITS.clips, `more than ${LIMITS.clips} clips`);
    say(notes <= LIMITS.notes, `more than ${LIMITS.notes} notes`);
  } catch {
    out.push("not a project");
  }
  return out;
}

// ---- changing it: every function gives a new project

let count = 0;
export const freshId = (p: string): string =>
  `${p}${Date.now().toString(36)}${(count++).toString(36)}`;

export const withTrack = (
  p: Project,
  id: string,
  by: (t: StudioTrack) => StudioTrack,
): Project => ({
  ...p,
  tracks: p.tracks.map((t) => (t.id === id ? by(t) : t)),
});
export const withClip = (
  p: Project,
  id: string,
  by: (c: Clip) => Clip | Clip[] | null,
): Project => ({
  ...p,
  tracks: p.tracks.map((t) =>
    t.clips.some((c) => c.id === id)
      ? { ...t, clips: t.clips.flatMap((c) => (c.id === id ? (by(c) ?? []) : c)) }
      : t,
  ),
});
export const clipOf = (p: Project, id: string): { track: StudioTrack; clip: Clip } | null => {
  for (const track of p.tracks)
    for (const clip of track.clips) if (clip.id === id) return { track, clip };
  return null;
};

/** What sounds inside a clip from its beat `from`: a loop is turned so it goes on where it was. */
function from(c: Clip, by: number): Clip {
  if (c.kind === "sound") return { ...c, from: c.reverse ? c.from : c.from + by, in: 0 };
  const turn = by % c.loop;
  if (!turn) return c;
  const move = <T extends { at: number }>(l: T[]) =>
    l
      .map((n) => ({ ...n, at: (((n.at - turn) % c.loop) + c.loop) % c.loop }))
      .sort((a, b) => a.at - b.at);
  return c.kind === "notes" ? { ...c, notes: move(c.notes) } : { ...c, hits: move(c.hits) };
}

/** What sounds inside a clip until its beat `to`. */
const until = (c: Clip, to: number): Clip =>
  c.kind === "sound"
    ? { ...c, beats: to, out: 0, ...(c.reverse ? { from: c.from + c.beats - to } : {}) }
    : { ...c, beats: to };

/** Cut a clip in two at a beat of the piece. */
export const splitClip = (p: Project, id: string, at: number): Project =>
  withClip(p, id, (c) => {
    const by = at - c.at;
    if (by <= 0.01 || by >= c.beats - 0.01) return c;
    return [until(c, by), { ...from(c, by), id: freshId("c"), at, beats: c.beats - by }];
  });

/** Some parts silent between two beats of the piece; after it they go on where they would have been. */
export const hushed = (p: Project, roles: readonly Role[], a: number, z: number): Project => ({
  ...p,
  tracks: p.tracks.map((t) =>
    roles.includes(t.role)
      ? {
          ...t,
          clips: t.clips.flatMap((c) => {
            const end = c.at + c.beats;
            if (end <= a || c.at >= z) return [c];
            return [
              ...(c.at < a - 0.01 ? [until(c, a - c.at)] : []),
              ...(end > z + 0.01
                ? [{ ...from(c, z - c.at), id: freshId("c"), at: z, beats: end - z }]
                : []),
            ];
          }),
        }
      : t,
  ),
});

export const moveClip = (p: Project, id: string, at: number, track?: string): Project => {
  const found = clipOf(p, id);
  if (!found) return p;
  const clip = { ...found.clip, at: Math.max(0, at) };
  const goes = p.tracks.find((t) => t.id === track);
  const fits = goes && goes.id !== found.track.id && takes(goes, clip);
  const next = fits
    ? withTrack(
        withClip(p, id, () => null),
        goes.id,
        (t) => ({ ...t, clips: [...t.clips, clip] }),
      )
    : withClip(p, id, () => clip);
  return { ...next, beats: Math.max(next.beats, clip.at + clip.beats) };
};
/** Whether a track can sound a clip: drums on drums, notes where there is an instrument, sounds anywhere but there. */
export const takes = (t: StudioTrack, c: Clip): boolean =>
  c.kind === "drums" ? !!t.kit : c.kind === "notes" ? !!t.instrument : !t.kit && !t.instrument;

/** Longer or shorter: a clip of notes repeats, a sound shows more of itself. */
export const sizeClip = (p: Project, id: string, beats: number): Project => {
  const next = withClip(p, id, (c) => ({ ...c, beats: Math.max(0.25, beats) }));
  const c = clipOf(next, id)?.clip;
  return c ? { ...next, beats: Math.max(next.beats, c.at + c.beats) } : next;
};
export const doubleClip = (p: Project, id: string): Project =>
  withFit(withClip(p, id, (c) => [c, { ...c, id: freshId("c"), at: c.at + c.beats }]));

const withFit = (p: Project): Project => ({
  ...p,
  beats: Math.max(p.beats, ...p.tracks.flatMap((t) => t.clips.map((c) => c.at + c.beats))),
});

export function addTrack(
  p: Project,
  t: Partial<StudioTrack> & Pick<StudioTrack, "name" | "role">,
): Project {
  if (p.tracks.length >= LIMITS.tracks) return p;
  return withFit({
    ...p,
    tracks: [
      ...p.tracks,
      {
        id: freshId("t"),
        gain: 0.8,
        pan: 0,
        mute: false,
        solo: false,
        clips: [],
        ...t,
        fx: { ...PLAIN, ...t.fx },
      },
    ],
  });
}

/** Every pitched thing up or down; the drums stay. */
export const transpose = (p: Project, by: number): Project => ({
  ...p,
  key: shiftKey(p.key, by),
  sounds: Object.fromEntries(
    Object.entries(p.sounds).map(([k, r]) => [
      k,
      r.make === "noise" ? r : { ...r, semitones: r.semitones + by },
    ]),
  ),
  tracks: p.tracks.map((t) => ({
    ...t,
    clips: t.clips.map((c) =>
      c.kind === "notes"
        ? {
            ...c,
            notes: c.notes.map((n) => ({ ...n, note: Math.min(120, Math.max(12, n.note + by)) })),
          }
        : c,
    ),
  })),
});

export const NAMES = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"] as const;
export function shiftKey(key: string, by: number): string {
  const [root, ...rest] = key.split(" ");
  const i = NAMES.indexOf(root as (typeof NAMES)[number]);
  return i < 0 ? key : [NAMES[(((i + Math.round(by)) % 12) + 12) % 12], ...rest].join(" ");
}

/** Take a stretch of the whole piece out, or play it twice: how a piece is made shorter and longer. */
export function cutBeats(p: Project, a: number, z: number): Project {
  return arranged(p, [
    [0, a],
    [z, p.beats],
  ]);
}
export function repeatBeats(p: Project, a: number, z: number): Project {
  return arranged(p, [
    [0, z],
    [a, p.beats],
  ]);
}
/** The piece as stretches of itself, one after the other. */
export function arranged(p: Project, parts: readonly (readonly [number, number])[]): Project {
  const tracks = p.tracks.map((t) => ({
    ...t,
    clips: [] as Clip[],
    moves: {} as NonNullable<StudioTrack["moves"]>,
  }));
  const sections: Section[] = [];
  let out = 0;
  parts.forEach(([a, z], turn) => {
    if (z <= a) return;
    p.tracks.forEach((t, i) => {
      const goes = tracks[i] as (typeof tracks)[number];
      for (const c of t.clips) {
        const s = Math.max(a, c.at);
        const e = Math.min(z, c.at + c.beats);
        if (e - s < 0.01) continue;
        const cut = s > c.at ? from(c, s - c.at) : c;
        goes.clips.push({ ...cut, id: turn ? freshId("c") : c.id, at: out + s - a, beats: e - s });
      }
      for (const [k, l] of Object.entries(t.moves ?? {}) as [Knob, Move[]][]) {
        const list = (goes.moves[k] ??= []);
        const edge = (at: number) => valueAt(l, at) as number;
        list.push(
          { at: out, to: edge(a) },
          ...l.filter((m) => m.at > a && m.at < z).map((m) => ({ ...m, at: out + m.at - a })),
          { at: out + z - a, to: edge(z) },
        );
      }
    });
    for (const s of p.sections) {
      const b = Math.max(a, s.at);
      const e = Math.min(z, s.at + s.beats);
      if (e > b) sections.push({ ...s, at: out + b - a, beats: e - b });
    }
    out += z - a;
  });
  return { ...p, beats: Math.max(1, out), sections, tracks };
}

export function valueAt(moves: readonly Move[] | undefined, at: number): number | null {
  if (!moves?.length) return null;
  let last = moves[0] as Move;
  if (at <= last.at) return last.to;
  for (const m of moves) {
    if (m.at >= at)
      return m.at === last.at
        ? m.to
        : last.to + ((at - last.at) * (m.to - last.to)) / (m.at - last.at);
    last = m;
  }
  return last.to;
}

/** Notes played by hand, moved onto the grid; `much` 1 is all the way, 0.5 keeps half of the feel. */
export const quantise = <T extends { at: number }>(
  list: readonly T[],
  grid: number,
  loop: number,
  much = 1,
): T[] =>
  list.map((n) => {
    const to = Math.round(n.at / grid) * grid;
    return { ...n, at: (n.at + (to - n.at) * much) % loop };
  });

// ---- undo

export type History = { past: Project[]; now: Project; next: Project[] };
export const startHistory = (now: Project): History => ({ past: [], now, next: [] });
export const did = (h: History, now: Project): History =>
  now === h.now ? h : { past: [...h.past.slice(-199), h.now], now, next: [] };
export const undone = (h: History): History => {
  const now = h.past[h.past.length - 1];
  return now ? { past: h.past.slice(0, -1), now, next: [h.now, ...h.next] } : h;
};
export const redone = (h: History): History => {
  const [now, ...next] = h.next;
  return now ? { past: [...h.past, h.now], now, next } : h;
};
