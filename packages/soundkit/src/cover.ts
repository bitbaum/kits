/**
 * A piece played by hand: its own tune over its own harmony, as somebody else would
 * have written them down. The recording opens it from far away and comes back in
 * the middle, so that one hears what it was and what it has become.
 */
import { along } from "./hands.js";
import { coloured, harmonyOf, scaleOf, type Harmony } from "./harmony.js";
import type { Score } from "./compose.js";
import type { Heard } from "./hear.js";
import { parseKey } from "./keys.js";
import { layerOver } from "./match.js";
import {
  NAMES,
  freshId,
  shiftKey,
  type Clip,
  type Instrument,
  type Project,
  type Recipe,
  type Role,
  type StudioNote,
  type StudioTrack,
} from "./project.js";
import { STYLES, byHand, type Style } from "./styles.js";
import { liftFor, sung, tuneBegins } from "./sung.js";
import {
  chanceFrom,
  drumLoop,
  grooveAt,
  layer,
  mannerOf,
  motif,
  noiseUnder,
  tempoNear,
  writtenOver,
  type Playing,
  type RemixOptions,
  type Retake,
} from "./writing.js";

/** Whose music is played: how far it is moved, how many of our beats one of its own lasts, and in which octave its tune is sung. */
type Voice = { h: Heard; shift: number; per: number; lift: number };
type Part = {
  name: string;
  of: Voice;
  /** The beat of the recording it begins on, and how many bars. */
  from: number;
  bars: number;
  /** The recording under it, by the name of its sound. */
  under?: "A" | "B" | "second";
  tune?: true;
  /** Played as at the end: in octaves, with everybody. */
  full?: true;
  drums: 0 | 1 | 2 | 3;
  loud: number;
};
/** The roles that are written, each from chances of its own: one can change and the others stay. */
const HANDS = ["bass", "chords", "lead", "drums"] as const;
type Hands = (typeof HANDS)[number];

export function cover(o: RemixOptions): Project {
  const st = mannerOf(o.style, o.parts);
  const own = STYLES[o.style] as Style;
  const h = o.heard;
  const metre = h.metre;
  const { bpm, per } = tempoNear(h.bpm, st.bpm, chanceFrom(o.seed));
  const second = 60 / bpm;
  const turnOf = (r: Role) => o.turns?.[r] ?? 0;
  const wide = new Set(o.wide);
  const streams = HANDS.map((r, i) => chanceFrom(o.seed + turnOf(r) * 7919 + (i + 1) * 104729));
  const chanceOf = (r: Hands) => streams[HANDS.indexOf(r)] as () => number;

  // which bars of the recording, and how many: the whole is four and a half such passages
  const begin = turnOf("original")
    ? (h.phrases[turnOf("original") % Math.max(1, h.phrases.length)]?.from ?? 0)
    : tuneBegins(h);
  const room = Math.floor((h.beats.length - 1 - begin) / metre);
  const wanted = (o.seconds ?? 140) / 4.5 / (second * metre * per);
  let many = [4, 8, 16].reduce((a, x) =>
    Math.abs(Math.log(x / wanted)) < Math.abs(Math.log(a / wanted)) ? x : a,
  );
  const asked = many;
  while (many > 2 && room < many) many /= 2;
  // a short recording is played twice
  const laps = asked / many;
  const half = Math.max(1, many / 2);
  /** The beat on which so many bars from the beginning lie; past the end it is the beginning again. */
  const bar = (i: number, n: number) => begin + (i + n <= room ? i : 0) * metre;

  const singer = { sings: 74, ...st.lead };
  const voice = (x: Heard, shift: number, times: number, from: number, beats: number): Voice => {
    const tune = (x.tune ?? []).filter((n) => n.at >= from && n.at < from + beats);
    return { h: x, shift, per: times, lift: liftFor(tune, shift, singer) };
  };
  const me = voice(h, 0, per, begin, 2 * many * metre);
  const guest = o.over ? invited(o.over.heard) : null;
  /** The second recording: the stretch of it that agrees best, moved until it does. */
  function invited(b: Heard) {
    const fit = layerOver(h, { from: begin, beats: many * metre }, b);
    const times = tempoNear(b.bpm, [bpm, bpm], () => 0).per;
    const last = Math.floor((b.beats.length - 1 - fit.from) / b.metre);
    let bars = many;
    while (bars > 1 && (bars > last || bars * times > many * per * 1.5)) bars /= 2;
    return { ...voice(b, fit.semitones, times, fit.from, bars * b.metre), from: fit.from, bars };
  }
  // its tune is played only where it counts as this piece does; it is heard itself in any case
  const other = guest && guest.h.metre === metre ? guest : null;
  const parts: Part[] = [
    { name: "Intro", of: me, from: begin, bars: half, under: "A", drums: 1, loud: 0.82 },
    { name: "Tune", of: me, from: begin, bars: many, tune: true, drums: 1, loud: 1 },
    {
      name: "Other side",
      of: other ?? me,
      from: other?.from ?? bar(many, many),
      bars: other?.bars ?? many,
      tune: true,
      drums: 2,
      loud: 1.04,
    },
    {
      name: "Break",
      of: guest ?? me,
      from: guest?.from ?? bar(2 * many, half),
      bars: guest ? Math.max(1, guest.bars / 2) : half,
      under: guest ? "second" : "B",
      drums: 0,
      loud: 0.72,
    },
    {
      name: "Everything",
      of: me,
      from: begin,
      bars: many,
      tune: true,
      full: true,
      drums: 3,
      loud: 1.12,
    },
    { name: "Outro", of: me, from: bar(half, half), bars: half, under: "A", drums: 0, loud: 0.76 },
  ];

  const drummer = st.grooves.length ? grooveAt(o.parts?.drums ?? o.style, bpm) : null;
  const { groove, pace } = drummer ?? { groove: null, pace: 1 as const };
  const lilt = own.lilt ?? 0.5;
  /** Where a place in a beat falls when the second half of it comes late. */
  const late = (at: number) => {
    const whole = Math.floor(at + 1e-6);
    const x = at - whole;
    return whole + (x < 0.5 ? x * 2 * lilt : lilt + (x - 0.5) * 2 * (1 - lilt));
  };

  const clips: Partial<Record<Role | "far" | "second", Clip[]>> = {};
  const add = (to: Role | "far" | "second", c: Record<string, unknown>) =>
    (clips[to] ??= []).push({ id: freshId("c"), ...c } as Clip);
  const idea = motif(chanceOf("lead"), st.lead?.busy ?? 0.4);
  const keyOf = (p: Part) => ({ root: p.of.h.key.root + p.of.shift, minor: p.of.h.key.minor });
  const sings = (p: Part, from: number, beats: number) =>
    sung(p.of.h, { from, beats, second, ...p.of }, singer);

  const sections: Project["sections"] = [];
  let at = 0;
  parts.forEach((p, index) => {
    const beats = p.bars * p.of.h.metre;
    const lap = beats * p.of.per;
    const long = lap * (p.under ? 1 : laps);
    const last = index === parts.length - 1;
    sections.push({ name: p.name, at, beats: long });
    const under = p.under ?? (wide.has("original") && p.of === me ? "A" : null);
    if (under)
      add(under === "second" ? "second" : "far", {
        kind: "sound",
        sound: under,
        at,
        beats: lap,
        from: under === "A" ? ((p.from - begin) % (many * metre)) * per : 0,
        gain: p.name === "Break" ? 1.25 : 1,
        in: index ? Math.min(2, metre / 2) : 0.05,
        out: last ? metre : metre / 2,
      });
    if (wide.has("cloud") || (st.cloud > 0 && (p.full || p.under)))
      add("cloud", {
        kind: "sound",
        sound: "cloud",
        at,
        beats: long,
        from: 0,
        gain: 1,
        in: metre,
        out: metre,
      });
    at += long;
    // a second recording that counts otherwise is heard alone
    if (p.under === "second" && !other) return;

    // two harmonies to a bar of four where there is time to hear them
    const every = metre === 4 && 2 * p.of.per * second >= 1.1 ? 2 : metre;
    const barBeats = every * p.of.per;
    const tune = sings(p, p.from, beats);
    const chords = coloured(
      harmonyOf(p.of.h, p.from, beats, p.of.shift, every),
      st.colour,
      keyOf(p),
      Array.from({ length: beats / every }, (_, i) => sungIn(tune, i * barBeats, barBeats)),
    );
    if (last) chords[chords.length - 1] = home(keyOf(p));
    const playing = (r: Hands): Playing => ({
      st,
      metre,
      bpm,
      groove,
      pace,
      chance: chanceOf(r),
      seed: o.seed + turnOf(r),
      scale: scaleOf(keyOf(p)),
    });
    const put = (r: Hands, notes: readonly StudioNote[], from = at - long, len = lap) => {
      if (!notes.length) return;
      const chance = chanceOf(r);
      const loose = ((own.loose * (r === "lead" ? 0.6 : 1)) / 1000 / second) * 2;
      const played = notes.map((n) => {
        const start = late(n.at) + (chance() - 0.5) * loose;
        const on = Math.min(len - 0.02, Math.max(0, start));
        return {
          at: on,
          beats: Math.max(0.05, Math.min(late(n.at + n.beats), len) - on),
          note: n.note,
          loud: Math.min(1, Math.max(0.05, n.loud * p.loud * (0.95 + chance() * 0.1))),
        };
      });
      played.sort((a, b) => a.at - b.at);
      add(r, {
        kind: "notes",
        at: from,
        beats: len * (len === lap ? long / lap : 1),
        loop: len,
        notes: played,
      });
    };
    /** The last bar is one chord, and it rings. */
    const ending = (notes: StudioNote[], hand: readonly number[]): StudioNote[] => {
      const end = lap - barBeats;
      if (!last) return notes;
      return [
        ...notes
          .filter((n) => n.at < end - 0.01)
          .map((n) => ({ ...n, beats: Math.min(n.beats, end - n.at) })),
        ...hand.map((note, i) => ({
          at: end + (0.02 * i) / second,
          beats: barBeats,
          note,
          loud: 0.4,
        })),
      ];
    };
    const written = (r: "bass" | "chords" | "lead") => {
      // each alone, so that no other part has a hand in its chances
      const only = { bass: null, chords: null, ...(r === "lead" ? {} : { [r]: st[r] }) };
      const by = { ...playing(r), st: { ...st, ...only } };
      return writtenOver(chords, barBeats, by, r === "lead" ? idea : [])[r];
    };
    if (st.bass) {
      const l = written("bass");
      const deep = l.filter((n) => n.at >= lap - barBeats - 0.01).map((n) => n.note);
      put("bass", ending(l, deep.length ? [Math.min(...deep)] : []));
    }
    if (st.chords)
      put("chords", ending(written("chords"), chordAt(chords, st.chords.middle ?? 58)));
    if (st.lead && (p.tune || wide.has("lead"))) {
      const l = tune.length ? graced(pushed(tune), scaleOf(keyOf(p))) : written("lead");
      put("lead", p.full ? doubled(l) : l);
    } else if (st.lead && parts[index + 1]?.tune) {
      // what leads into the tune is sung over the end of what comes before it
      const lead = upbeat(parts[index + 1] as Part);
      put("lead", lead, at - metre, metre);
    }
    const level = wide.has("drums") && p.tune ? (Math.max(2, p.drums) as 2 | 3) : p.drums;
    const hits = level ? drumLoop(playing("drums"), level) : null;
    if (hits)
      add("drums", {
        kind: "drums",
        at: at - long,
        beats: long,
        loop: metre * 4,
        hits: hits.map((x) => ({
          ...x,
          at: pace === 1 ? late(x.at) : x.at,
          loud: x.loud * Math.min(1, p.loud),
        })),
      });
  });

  /** A long note is sometimes reached from beside it. */
  function graced(notes: StudioNote[], scale: readonly number[]): StudioNote[] {
    const much = own.graces ?? 0;
    const chance = chanceOf("lead");
    const small = 0.085 / second;
    return notes.flatMap((n, i) => {
      const before = notes[i - 1];
      if (!much || n.beats * second < 0.55 || n.at < small || chance() > much) return [n];
      const note = along(n.note, before && before.note < n.note ? -1 : 1, scale);
      return [{ at: n.at - small, beats: small, note, loud: n.loud * 0.72 }, n];
    });
  }
  /** A note on a beat comes half a beat too soon now and then, and stays. */
  function pushed(notes: StudioNote[]): StudioNote[] {
    const much = own.pushes ?? 0;
    const chance = chanceOf("lead");
    const out: StudioNote[] = [];
    for (const n of notes) {
      const last = out[out.length - 1];
      const on = Math.abs(n.at - Math.round(n.at)) < 0.02 && n.at > 0.4;
      // the first of a bar mostly stays where it is
      const early = much && on && (!last || n.at - last.at > 0.9);
      if (!early || chance() > much * (n.at % metre < 0.05 ? 0.5 : 1)) out.push(n);
      else {
        if (last && last.at + last.beats > n.at - 0.5) last.beats = n.at - 0.5 - last.at;
        out.push({ ...n, at: n.at - 0.5, beats: n.beats + 0.5 });
      }
    }
    return out;
  }
  /** The same an octave lower where there is room under it, or else above. */
  function doubled(notes: StudioNote[]): StudioNote[] {
    return notes.flatMap((n) => {
      if (n.beats < 0.12) return [n];
      const down = n.note - 12 > (st.chords?.middle ?? 58) + 2;
      return [n, { ...n, note: n.note + (down ? -12 : 12), loud: n.loud * (down ? 0.62 : 0.45) }];
    });
  }
  /** The notes before a passage that lead into it without a stop, laid on the last bar before it. */
  function upbeat(p: Part): StudioNote[] {
    const reach = Math.min(p.from, metre / 2);
    const to = reach * p.of.per;
    const l = sings(p, p.from - reach, reach);
    const out: StudioNote[] = [];
    for (let i = l.length - 1; i >= 0; i--) {
      const n = l[i] as StudioNote;
      const next = out[0]?.at ?? to;
      if (n.at + n.beats < next - 0.3 || n.beats > 1.6) break;
      out.unshift({ ...n, beats: next - n.at });
    }
    return out.filter((n) => n.at >= to - metre).map((n) => ({ ...n, at: n.at + metre - to }));
  }

  const marksOf = (x: Heard, from: number, beats: number) => {
    const m = x.beats.slice(from, from + beats + 1);
    while (m.length < beats + 1) m.push((m[m.length - 1] as number) + 60 / x.bpm);
    return m;
  };
  const loop = (name: string, from: number, beats: number): Recipe => ({
    name: `${o.source.title}, ${name}`,
    source: o.source.id,
    semitones: 0,
    make: "loop",
    marks: marksOf(h, from, beats),
    per,
  });
  const A = marksOf(h, begin, many * metre);
  const sounds: Record<string, Recipe> = {
    A: loop("the tune", begin, many * metre),
    ...(guest ? {} : { B: loop("the other side", bar(2 * many, half), half * metre) }),
  };
  if (guest && o.over)
    sounds.second = {
      name: o.over.source.title,
      source: o.over.source.id,
      semitones: guest.shift,
      make: "loop",
      marks: marksOf(guest.h, guest.from, Math.max(1, guest.bars / 2) * guest.h.metre),
      per: guest.per,
    };
  if (clips.cloud)
    sounds.cloud = {
      name: `${o.source.title}, held`,
      source: o.source.id,
      semitones: turnOf("cloud") % 2 ? -12 : 0,
      make: "cloud",
      from: A[0] as number,
      to: A[A.length - 1] as number,
      beats: Math.min(256, many * metre * per * laps),
      seed: o.seed + turnOf("cloud"),
    };
  const noise = noiseUnder(st, at, bpm, o.seed);
  if (noise) sounds.noise = noise.sound;

  const tracks: StudioTrack[] = [];
  const put = layer(tracks, o.style, o);
  const far = clips.far ?? [];
  put("far", "Recording, far away", "original", far, st.original);
  // where it is alone it is nearer
  const near = { ...st.original, gain: st.original.gain * 1.2, tone: 0, space: 0.35, wow: 0 };
  put("second", "Second recording", "original", clips.second ?? [], near);
  put("cloud", "Held sound", "cloud", clips.cloud ?? [], {
    gain: 0.3 + st.cloud * 0.3,
    cut: 0.25,
    tone: -0.25,
    space: 0.5,
  });
  const by = (x: { play: Instrument } | null) => (x ? { instrument: x.play } : {});
  const none = { gain: 0 };
  put("chords", "Chords", "chords", clips.chords ?? [], st.chords ?? none, {
    pan: -0.06,
    ...by(st.chords),
  });
  put("lead", "Tune", "lead", clips.lead ?? [], st.lead ?? none, { pan: 0.08, ...by(st.lead) });
  put("bass", "Bass", "bass", clips.bass ?? [], st.bass ?? none, by(st.bass));
  put("drums", "Drums", "drums", clips.drums ?? [], st.drums, { kit: st.kit });
  if (noise) put("noise", noise.name, "noise", noise.clips, { gain: 0.35 });

  return {
    v: 1,
    name: `${o.source.title}${o.over ? ` × ${o.over.source.title}` : ""} (${o.style})`,
    seed: o.seed,
    bpm,
    // what swings by eighths is written so; the grid swings by sixteenths
    swing: groove && pace === 1 && lilt === 0.5 ? groove.swing : 0.5,
    metre,
    beats: at,
    key: shiftKey(`${NAMES[h.key.root]} ${h.key.minor ? "minor" : "major"}`, 0),
    style: o.style,
    from: o.source.id,
    sections,
    sounds,
    tracks,
    master: { ...st.master, gain: 1 },
    credits: [...new Set([...o.source.credits, ...(o.over?.source.credits ?? [])])],
  };
}

/**
 * What the hands do in a manner, over a chord and its fifth in turn: for a picture of
 * it. Null for a manner that is played by a machine.
 */
export function handsOf(
  style: string,
  bars = 2,
): { beats: number; bass: StudioNote[]; chords: StudioNote[] } | null {
  if (!STYLES[style] || !byHand(style)) return null;
  const st = STYLES[style] as Style;
  const metre = st.metre ?? 4;
  const over = Array.from({ length: bars }, (_, i) =>
    i % 2 ? { root: 7, tones: [7, 11, 2] } : { root: 0, tones: [0, 4, 7] },
  );
  const { bass, chords } = writtenOver(
    over,
    metre,
    {
      st,
      metre,
      bpm: (st.bpm[0] + st.bpm[1]) / 2,
      groove: null,
      pace: 1,
      chance: chanceFrom(1),
      seed: 1,
      scale: scaleOf({ root: 0, minor: false }),
    },
    [],
  );
  return { beats: bars * metre, bass, chords };
}

/** The classes of the notes the tune has there, the longest first; none that only passes. */
function sungIn(tune: readonly StudioNote[], from: number, beats: number): number[] {
  const lasts = new Map<number, number>();
  for (const n of tune) {
    const x = Math.min(n.at + n.beats, from + beats) - Math.max(n.at, from);
    if (x > 0.05) lasts.set(n.note % 12, (lasts.get(n.note % 12) ?? 0) + x);
  }
  const all = [...lasts].sort((a, b) => b[1] - a[1]);
  return all.filter(([, x], i) => !i || x >= Math.min(0.5, beats / 8)).map(([k]) => k);
}

/** New music played by hand: a score is taken as if it had been heard. */
export function coverOf(s: Score, style: string, name: string, take: Retake = {}): Project {
  const key = parseKey(s.key) ?? { tonic: 0, minor: false };
  // a waltz has the first three beats of every bar, where it was not written as one
  const own = s.metre ?? 4;
  const metre = own === 3 ? 3 : (STYLES[style]?.metre ?? 4);
  const count = s.bars * metre;
  const at = (x: number) => Math.floor(x / own) * metre + (x % own);
  const chroma = Array.from({ length: count }, () => new Array<number>(12).fill(0));
  const low = new Array<number>(count).fill(key.tonic);
  for (let i = 0; i < count; i++) {
    const bar = Math.floor(i / metre);
    const beat = bar * own + (i % metre);
    const now = s.pad.filter((n) => n.at <= beat + 0.1 && n.at + n.beats > beat + 0.7);
    for (const n of now) (chroma[i] as number[])[n.note % 12] = 1;
    if (s.roots) low[i] = s.roots[bar] as number;
    else if (now.length) low[i] = Math.min(...now.map((n) => n.note)) % 12;
  }
  const heard: Heard = {
    seconds: (count * 60) / s.bpm,
    bpm: s.bpm,
    steady: 1,
    beats: Array.from({ length: count + 1 }, (_, i) => (i * 60) / s.bpm),
    metre,
    downs: Array.from({ length: s.bars }, (_, i) => i * metre),
    chroma,
    low,
    loud: new Array<number>(count).fill(0.5),
    bass: new Array<number>(count).fill(0.3),
    tonal: 1,
    punch: 0.3,
    key: { root: key.tonic, minor: key.minor },
    phrases: [{ from: 0, beats: metre * 4, score: 1 }],
    tune: s.lead
      .filter((n) => n.at % own < metre - 0.05)
      .map((n) => ({
        at: at(n.at),
        beats: Math.min(n.beats, metre < own ? metre - (n.at % own) : n.beats),
        note: n.note,
      })),
  };
  const p = cover({
    heard,
    style,
    seed: s.seed,
    source: { id: "", title: name, credits: [] },
    ...take,
  });
  return {
    ...p,
    name,
    key: s.key,
    from: null,
    feeling: s.feeling,
    sounds: p.sounds.noise ? { noise: p.sounds.noise } : {},
    tracks: p.tracks.filter((t) => t.role !== "original" && t.role !== "cloud"),
  };
}

/** The chord a piece comes home to. */
const home = (key: { root: number; minor: boolean }): Harmony => {
  const r = ((key.root % 12) + 12) % 12;
  return { root: r, tones: [r, (r + (key.minor ? 3 : 4)) % 12, (r + 7) % 12] };
};
const chordAt = (chords: readonly Harmony[], middle: number): number[] =>
  (chords[chords.length - 1] as Harmony).tones
    .slice(0, 3)
    .map((t) => t + 12 * Math.round((middle - t) / 12))
    .sort((a, b) => a - b);
