/**
 * From a sentence to a track: which piece is meant, which manner, and a whole
 * arrangement of it. The recording is not played with a beat on top: its best
 * phrases are taken, put on a grid beat by beat, cut and turned, and the bass,
 * the chords and the tune are written from the notes that sound in it, so they
 * agree with it.
 *
 * Rules and a seed, no model: the same sentence and number make the same track.
 */
import { GROOVES, type Groove } from "./beat.js";
import type { Track } from "./catalogue.js";
import type { Score } from "./compose.js";
import { cover, coverOf } from "./cover.js";
import { harmonyOf, scaleOf, type Harmony } from "./harmony.js";
import type { Heard, TuneNote } from "./hear.js";
import { parseKey } from "./keys.js";
import { parseLicence } from "./licence.js";
import { layerOver } from "./match.js";
import {
  NAMES,
  arranged,
  freshId,
  shiftKey,
  transpose,
  type Clip,
  type Hit,
  type Knob,
  type Move,
  type Project,
  type Recipe,
  type Role,
  type StudioNote,
  type StudioTrack,
} from "./project.js";
import { STYLES, byHand, type Style } from "./styles.js";
import { liftFor, sung } from "./sung.js";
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

// ---- the arrangement

type Part = {
  name: string;
  /** Times the four-bar loop. */
  loops: number;
  original: "A" | "B" | "chop" | "far" | null;
  drums: 0 | 1 | 2 | 3;
  bass: boolean;
  chords: boolean;
  lead: boolean;
  cloud: boolean;
};
const part = (
  name: string,
  loops: number,
  original: Part["original"],
  drums: Part["drums"],
  rest: string,
): Part => ({
  name,
  loops,
  original,
  drums,
  bass: rest.includes("b"),
  chords: rest.includes("c"),
  lead: rest.includes("l"),
  cloud: rest.includes("o"),
});
const FORMS: Record<Exclude<Style["form"], "played">, Part[]> = {
  song: [
    part("Intro", 1, "far", 0, "o"),
    part("Tune", 1, "A", 0, "oc"),
    part("Beat", 1, "A", 1, "b"),
    part("Full", 2, "A", 2, "bcl"),
    part("Other side", 1, "B", 2, "bc"),
    part("Break", 1, "far", 0, "oc"),
    part("Cut up", 1, "chop", 3, "bcl"),
    part("Everything", 2, "A", 3, "bclo"),
    part("Outro", 1, "far", 0, "oc"),
  ],
  club: [
    part("Intro", 1, "far", 0, "oc"),
    part("Beat", 1, null, 1, "o"),
    part("Build", 1, "chop", 1, "c"),
    part("Drop", 2, "chop", 3, "bcl"),
    part("Tune", 1, "A", 2, "bcl"),
    part("Break", 1, "A", 0, "oc"),
    part("Rise", 1, "B", 1, "oc"),
    part("Drop", 2, "chop", 3, "bcl"),
    part("Everything", 1, "A", 3, "bcl"),
    part("Outro", 1, null, 1, "bo"),
  ],
  beat: [
    part("Intro", 1, "far", 0, ""),
    part("Beat", 2, "A", 2, "b"),
    part("Flip", 2, "chop", 2, "bc"),
    part("Other side", 1, "B", 2, "b"),
    part("Break", 1, "A", 0, "c"),
    part("Flip", 2, "chop", 3, "bc"),
    part("Beat", 1, "A", 2, "bc"),
    part("Outro", 1, "far", 0, "c"),
  ],
  drift: [
    part("Dawn", 1, null, 0, "o"),
    part("Tune", 1, "far", 0, "oc"),
    part("Low", 1, "far", 0, "ocb"),
    part("Wide", 2, "A", 1, "ocbl"),
    part("Other side", 1, "B", 1, "ocbl"),
    part("Still", 1, "far", 0, "ol"),
    part("Dusk", 1, "far", 0, "oc"),
  ],
};

/** A section with one part playing in it, unless it is one that breathes. */
const alongside = (x: Part, role: Role): Part =>
  /^(Intro|Break|Outro|Dawn|Still|Dusk)$/.test(x.name)
    ? x
    : {
        ...x,
        ...(role === "drums" ? { drums: Math.max(2, x.drums) as Part["drums"] } : {}),
        ...(role === "bass" || role === "chords" || role === "lead" || role === "cloud"
          ? { [role]: true }
          : {}),
      };

/** A whole arrangement from a heard recording. */
export function remix(o: RemixOptions): Project {
  if (byHand(o.style)) return cover(o);
  const st = mannerOf(o.style, o.parts);
  const h = o.heard;
  const chance = chanceFrom(o.seed);
  const turnOf = (r: Role) => o.turns?.[r] ?? 0;
  const pick = <T>(l: readonly T[]): T => l[Math.floor(chance() * l.length)] as T;
  const drawn = pick(st.shift); // drawn all the same: the rest of the seed stays what it was
  const shift = o.shift ?? drawn;
  const metre = h.metre;

  const { bpm, per } = tempoNear(h.bpm, st.bpm, chance);

  const phrases = h.phrases.length ? h.phrases : [{ from: 0, beats: 4, score: 0 }];
  const A = phrases[turnOf("original") % phrases.length] as Heard["phrases"][number];
  const others = phrases.filter((x) => x !== A);
  const B = others[Math.floor(chance() * Math.min(2, others.length))] ?? A;
  const marksOf = (p: typeof A) => {
    const m = h.beats.slice(p.from, p.from + p.beats + 1);
    while (m.length < p.beats + 1) m.push((m[m.length - 1] as number) + 60 / h.bpm);
    return m;
  };
  const sounds: Record<string, Recipe> = {
    A: {
      name: `${o.source.title}, the tune`,
      source: o.source.id,
      semitones: shift,
      make: "loop",
      marks: marksOf(A),
      per,
    },
    B: {
      name: `${o.source.title}, the other side`,
      source: o.source.id,
      semitones: shift,
      make: "loop",
      marks: marksOf(B),
      per,
    },
  };
  const loop = A.beats * per; // beats of the new piece one phrase takes
  // a loop of the arrangement is four bars or more, whole phrases
  const unit = loop * Math.max(1, Math.ceil((metre * 4) / loop));
  const form = FORMS[st.form as keyof typeof FORMS].map((x) => (o.wide ?? []).reduce(alongside, x));
  const loops = form.reduce((a, p) => a + p.loops, 0);
  const wanted = o.seconds ?? 165;
  const times = Math.max(1, Math.round(wanted / ((loops * unit * 60) / bpm)));
  const size = unit * times;

  const chordsA = harmonyOf(h, A.from, A.beats, shift);
  const chordsB = harmonyOf(h, B.from, B.beats, shift);
  const barBeats = metre * per; // how long one bar of the recording lasts now
  const cloudBeats = Math.min(size, metre * 16);
  const mk = marksOf(A);
  sounds.cloud = {
    name: `${o.source.title}, held`,
    source: o.source.id,
    semitones: shift - (chance() < 0.4 !== turnOf("cloud") % 2 > 0 ? 12 : 0),
    make: "cloud",
    from: mk[0] as number,
    to: mk[mk.length - 1] as number,
    beats: cloudBeats,
    seed: o.seed + turnOf("cloud"),
  };
  const own = st.grooves.length ? (GROOVES[pick(st.grooves)] as Groove) : null;
  // drums of another manner keep the piece's tempo: jungle at 84 is jungle at 168
  const given = o.parts?.drums ? grooveAt(o.parts.drums, bpm) : null;
  const { groove, pace } = given ?? { groove: own, pace: 1 as const };
  /** Everybody plays from one stream of chances, a part in another take from its own. */
  const play = (r?: Role): Playing => {
    const turn = r ? turnOf(r) : 0;
    const own = turn ? chanceFrom(o.seed + turn * 7919) : chance;
    const scale = scaleOf({ ...h.key, root: h.key.root + shift });
    return { st, metre, bpm, groove, pace, chance: own, seed: o.seed + turn, scale };
  };
  const sections: Project["sections"] = [];
  const clips: Record<Role, Clip[]> = {
    original: [],
    cloud: [],
    drums: [],
    bass: [],
    chords: [],
    lead: [],
    noise: [],
    mine: [],
  };
  const far: Clip[] = [];
  const add = (role: Role, c: Record<string, unknown>) =>
    clips[role].push({ id: freshId("c"), ...c } as Clip);

  // what repeats is written once per side of the piece, so that a change by hand has one place
  const busy = st.lead?.busy ?? 0.4;
  const idea = motif(chance, busy);
  const written = { A: over(chordsA), B: over(chordsB) };
  // where the recording is cut up or silent, somebody else has its tune
  const singer = { sings: 76, ...st.lead };
  const [tuneA, tuneB] = [A, B].map((x) =>
    (h.tune ?? []).filter((n) => n.at >= x.from && n.at < x.from + x.beats),
  ) as [TuneNote[], TuneNote[]];
  const lift = liftFor([...tuneA, ...tuneB], shift, singer);
  const real = ([A, B] as const).map((x) =>
    sung(h, { from: x.from, beats: x.beats, per, second: 60 / bpm, shift, lift }, singer),
  );
  const tuneOn = (side: "A" | "B", mode: Part["original"]) => {
    const own = real[side === "A" ? 0 : 1] as StudioNote[];
    const alone = mode === "chop" || mode === null || st.lead?.sings !== undefined;
    const first = !turnOf("lead") || st.lead?.sings !== undefined;
    return alone && first && own.length > 3 ? own : written[side].lead;
  };
  function over(chords: Harmony[]) {
    const w = writtenOver(chords, barBeats, play(), idea);
    for (const r of ["bass", "chords", "lead"] as const)
      if (turnOf(r)) {
        const by = play(r);
        w[r] = writtenOver(chords, barBeats, by, motif(by.chance, busy))[r];
      }
    return w;
  }
  const beatsOf = [null, ...([1, 2, 3] as const).map((l) => drumLoop(play("drums"), l))];

  const moves: Partial<Record<Role, Partial<Record<Knob | "gain", Move[]>>>> = {
    original: { tone: [], cut: [] },
    chords: { tone: [] },
  };
  let at = 0;
  form.forEach((p, index) => {
    const beats = p.loops * size;
    const side = p.original === "B" ? "B" : "A";
    const w = written[side];
    sections.push({ name: p.name, at, beats });
    const fades = p.original === "far";
    if (p.original === "A" || p.original === "B" || fades) {
      for (let x = 0; x < beats - 0.01; x += loop)
        (fades ? far : clips.original).push({
          id: freshId("c"),
          kind: "sound",
          sound: side,
          at: at + x,
          beats: Math.min(loop, beats - x),
          from: 0,
          gain: 1,
          in: 0.02,
          out: 0.06,
        });
    } else if (p.original === "chop") chopped(at, beats, index);
    if (p.cloud && st.cloud > 0)
      for (let x = 0; x < beats - 0.01; x += cloudBeats)
        add("cloud", {
          kind: "sound",
          sound: "cloud",
          at: at + x,
          beats: Math.min(cloudBeats, beats - x),
          from: 0,
          gain: 1,
          in: x ? 0.5 : metre,
          out: metre,
        });
    const kit = beatsOf[p.drums];
    if (kit) add("drums", { kind: "drums", at, beats, loop: metre * 4, hits: kit });
    if (p.bass && w.bass.length)
      add("bass", { kind: "notes", at, beats, loop: w.len, notes: w.bass });
    if (p.chords && w.chords.length)
      add("chords", { kind: "notes", at, beats, loop: w.len, notes: w.chords });
    const tune = tuneOn(side, p.original);
    if (p.lead && st.lead && tune.length)
      add("lead", { kind: "notes", at, beats, loop: w.len, notes: tune });
    // a held breath before the beat comes in: the melted recording backwards
    const next = form[index + 1];
    if (next && next.drums > p.drums && st.form !== "drift")
      add("cloud", {
        kind: "sound",
        sound: "cloud",
        at: at + beats - metre,
        beats: metre,
        from: 0,
        gain: 1.3,
        reverse: true,
        in: metre * 0.9,
        out: 0.03,
      });
    // the filter opens towards a fuller part and closes into a thinner one
    const base = st.original.tone ?? 0;
    const opens = next && next.drums > p.drums && !p.drums;
    const list = (moves.original as Record<string, Move[]>).tone as Move[];
    list.push(
      { at, to: opens ? Math.max(-0.9, base - 0.4) : base },
      { at: at + beats - 0.05, to: opens ? Math.min(0.2, base + 0.15) : base },
    );
    const ch = (moves.chords as Record<string, Move[]>).tone as Move[];
    const cb = st.chords?.tone ?? 0;
    ch.push(
      { at, to: opens ? cb - 0.35 : cb },
      { at: at + beats - 0.05, to: opens ? cb + 0.1 : cb },
    );
    at += beats;
  });
  const total = at;

  /** The recording in pieces, each still at its own place in the harmony. */
  function chopped(start: number, beats: number, index: number) {
    const grid = st!.chop > 0.65 && bpm < 150 ? 0.5 : 1;
    const cells = Math.round(Math.min(loop, metre * 4) / grid);
    const bar = Math.round(metre / grid);
    const pattern = Array.from({ length: cells }, (_, i) => {
      const home = Math.floor(i / bar) * bar;
      const r = chance();
      return {
        cell: r < st!.chop * 0.55 ? home + pick([0, 0, Math.floor(bar / 2), bar - 1]) : i,
        back: chance() < st!.chop * 0.1,
        twice: chance() < st!.chop * 0.16,
        rest: i % bar !== 0 && chance() < st!.chop * 0.18,
      };
    });
    const round = cells * grid;
    for (let x = 0, turn = 0; x < beats - 0.01; x += round, turn++)
      for (let i = 0; i < cells; i++) {
        const c = pattern[i] as (typeof pattern)[number];
        if (c.rest) continue;
        const here = x + i * grid;
        if (here >= beats) break;
        // neighbours that follow on are one clip
        let long = 1;
        while (
          !c.twice &&
          !c.back &&
          i + long < cells &&
          !(pattern[i + long] as typeof c).rest &&
          !(pattern[i + long] as typeof c).twice &&
          !(pattern[i + long] as typeof c).back &&
          (pattern[i + long] as typeof c).cell === c.cell + long
        )
          long++;
        const from0 = ((x % loop) + c.cell * grid) % loop;
        const times = c.twice && turn % 2 === index % 2 ? 2 : 1;
        for (let k = 0; k < times; k++)
          add("original", {
            kind: "sound",
            sound: "A",
            at: start + here + (k * grid) / times,
            beats: Math.min((grid * long) / times, beats - here),
            from: from0,
            gain: 1,
            in: 0.015,
            out: 0.05,
            ...(c.back ? { reverse: true } : {}),
          });
        i += long - 1;
      }
  }

  // a second recording: the stretch of it that agrees best, moved until it does, taking turns with the first and then over it
  const second: Clip[] = [];
  if (o.over) {
    const b = o.over.heard;
    const fit = layerOver(h, A, b, { shift });
    let times2 = 1;
    let least2 = Infinity;
    for (const k of [0.5, 1, 2, 4]) {
      const bend = Math.abs(Math.log2(bpm / (b.bpm * k))) + (k === per ? 0 : 0.12);
      if (bend < least2) {
        least2 = bend;
        times2 = k;
      }
    }
    const marks = b.beats.slice(fit.from, fit.from + fit.beats + 1);
    while (marks.length < fit.beats + 1)
      marks.push((marks[marks.length - 1] as number) + 60 / b.bpm);
    sounds.second = {
      name: o.over.source.title,
      source: o.over.source.id,
      semitones: fit.semitones,
      make: "loop",
      marks,
      per: times2,
    };
    const long = fit.beats * times2;
    form.forEach((p, i) => {
      const s = sections[i] as Project["sections"][number];
      const alone = p.original === "B";
      if (!alone && !(p.lead || p.name === "Break" || p.name === "Everything")) return;
      if (alone)
        clips.original = clips.original.filter((c) => c.at < s.at || c.at >= s.at + s.beats);
      for (let x = 0; x < s.beats - 0.01; x += long)
        second.push({
          id: freshId("c"),
          kind: "sound",
          sound: "second",
          at: s.at + x,
          beats: Math.min(long, s.beats - x),
          from: 0,
          gain: alone ? 1 : 0.8,
          in: 0.02,
          out: 0.06,
        });
      // two tunes are company: the written one steps back
      clips.lead = clips.lead.filter((c) => c.at < s.at || c.at >= s.at + s.beats);
    });
  }

  const noise = noiseUnder(st, total, bpm, o.seed);
  if (noise) sounds.noise = noise.sound;
  const tracks: StudioTrack[] = [];
  const put = layer(tracks, o.style, o);
  put("original", "Recording", "original", clips.original, st.original, {
    moves: { tone: joined(moves.original?.tone) },
  });
  put("far", "Recording, far away", "original", far, {
    ...st.original,
    gain: st.original.gain * 0.8,
    tone: Math.max(-0.75, (st.original.tone ?? 0) - 0.3),
    space: Math.min(1, (st.original.space ?? 0) + 0.4),
    wow: Math.min(1, (st.original.wow ?? 0) + 0.1),
    duck: 0,
  });
  // the second leaves the low notes to the first
  put(
    "second",
    "Second recording",
    "original",
    second,
    { ...st.original, cut: Math.max(0.45, st.original.cut ?? 0) },
    { pan: -0.15 },
  );
  put("cloud", "Held sound", "cloud", clips.cloud, {
    gain: 0.35 + st.cloud * 0.35,
    cut: 0.2,
    tone: -0.2,
    space: 0.35,
    wow: (st.original.wow ?? 0) * 0.5,
    duck: 0.45,
  });
  put("chords", "Chords", "chords", clips.chords, st.chords ?? { gain: 0 }, {
    ...(st.chords ? { instrument: st.chords.play } : {}),
    moves: { tone: joined(moves.chords?.tone) },
  });
  put("lead", "Tune", "lead", clips.lead, st.lead ?? { gain: 0 }, {
    pan: 0.18,
    ...(st.lead ? { instrument: st.lead.play } : {}),
  });
  put(
    "bass",
    "Bass",
    "bass",
    clips.bass,
    st.bass ?? { gain: 0 },
    st.bass ? { instrument: st.bass.play } : {},
  );
  put("drums", "Drums", "drums", clips.drums, st.drums, { kit: st.kit });
  if (noise) put("noise", noise.name, "noise", noise.clips, { gain: 0.35 });
  if (!clips.cloud.length) delete sounds.cloud;
  if (![...clips.original, ...far].some((c) => c.kind === "sound" && c.sound === "B"))
    delete sounds.B;

  return {
    v: 1,
    name: `${o.source.title}${o.over ? ` × ${o.over.source.title}` : ""} (${o.style})`,
    seed: o.seed,
    bpm,
    // a groove at another pace falls between the sixteenths that swing
    swing: pace === 1 ? st.swing : 0.5,
    metre,
    beats: total,
    key: shiftKey(`${NAMES[h.key.root]} ${h.key.minor ? "minor" : "major"}`, shift),
    style: o.style,
    from: o.source.id,
    sections,
    sounds,
    tracks,
    master: { ...st.master, gain: 1 },
    credits: [...new Set([...o.source.credits, ...(o.over?.source.credits ?? [])])],
  };
}

/** Points in order, none said twice. */
const joined = (l: Move[] | undefined): Move[] =>
  (l ?? []).filter((m, i, a) => !i || m.to !== (a[i - 1] as Move).to || m.to !== a[i + 1]?.to);

/**
 * A score from `compose` as a project in a style: new music that can be opened,
 * changed and mixed like a remix. A part in another take, or in another
 * manner, is written anew over the score's own chords.
 */
export function projectFrom(s: Score, style: string, name: string, o: Retake = {}): Project {
  if (byHand(style)) return coverOf(s, style, name, o);
  if (s.metre === 3) throw new Error(`a piece in three is played by hand, not as ${style}`);
  if (s.lines) return producedFrom(s, s.lines, style, name, o);
  const st = mannerOf(style, o.parts);
  const chance = chanceFrom(s.seed);
  const beats = s.bars * 4;
  const quarter = Math.max(16, Math.round(beats / 8 / 16) * 16);
  const given = o.parts?.drums ? grooveAt(o.parts.drums, s.bpm) : null;
  const first = s.drums ? s.drums.groove : st.grooves[0];
  const { groove, pace } = given ?? {
    groove: first ? (GROOVES[first] as Groove) : null,
    pace: 1 as const,
  };
  const play = (r: Role): Playing => {
    const turn = o.turns?.[r] ?? 0;
    const own = turn ? chanceFrom(s.seed + turn * 7919) : chance;
    const key = parseKey(s.key) ?? { tonic: 0, minor: false };
    const scale = scaleOf({ root: key.tonic, minor: key.minor });
    return { st, metre: 4, bpm: s.bpm, groove, pace, chance: own, seed: s.seed + turn, scale };
  };
  const sections = Array.from(
    { length: Math.ceil(beats / quarter) },
    (_, i, a = Math.ceil(beats / quarter)) => ({
      name: i === 0 ? "Intro" : i === a - 1 ? "Outro" : i % 4 === 3 ? "Break" : `Part ${i}`,
      at: i * quarter,
      beats: Math.min(quarter, beats - i * quarter),
    }),
  );
  const cut = (notes: readonly StudioNote[]): Clip[] =>
    sections.flatMap((x) => {
      const mine = notes
        .filter((n) => n.at >= x.at && n.at < x.at + x.beats)
        .map((n) => ({ ...n, at: n.at - x.at }));
      return mine.length
        ? [
            {
              id: freshId("c"),
              kind: "notes" as const,
              at: x.at,
              beats: x.beats,
              loop: x.beats,
              notes: mine,
            },
          ]
        : [];
    });
  const playing = (x: { name: string }) =>
    x.name !== "Intro" && x.name !== "Outro" && x.name !== "Break";
  const between = (notes: readonly StudioNote[]) =>
    notes.filter((n) => sections.some((x) => playing(x) && n.at >= x.at && n.at < x.at + x.beats));

  const harmony = chordsOf(s);
  const anew = (r: Role) => !!o.parts?.[r] || !!o.turns?.[r];
  const written = (r: "bass" | "chords" | "lead") => {
    const by = play(r);
    return writtenOver(harmony, 4, by, motif(by.chance, st.lead?.busy ?? 0.4))[r];
  };
  const bass =
    anew("bass") || (!s.bass.length && s.pad.length && groove) ? between(written("bass")) : s.bass;
  const drums: Clip[] = [];
  if (groove)
    sections.filter(playing).forEach((x, i) => {
      const hits = drumLoop(play("drums"), i > 2 ? 3 : 2) as Hit[];
      drums.push({ id: freshId("c"), kind: "drums", at: x.at, beats: x.beats, loop: 16, hits });
    });
  const sounds: Record<string, Recipe> = {};
  const noise = noiseUnder(st, beats, s.bpm, s.seed);
  if (noise) sounds.noise = noise.sound;
  const tracks: StudioTrack[] = [];
  const put = layer(tracks, style, o);
  const tune = st.lead ?? { gain: 0.5, echo: s.echo, space: 0.4, play: s.voice };
  put(
    "lead",
    "Tune",
    "lead",
    cut(anew("lead") ? written("lead") : s.lead),
    { ...tune, gain: Math.max(0.55, tune.gain) },
    { instrument: anew("lead") ? tune.play : s.voice },
  );
  const held = st.chords && st.chords.how !== "stabs" ? st.chords.play : "warm pad";
  put(
    "chords",
    "Chords",
    "chords",
    cut(anew("chords") && st.chords ? written("chords") : s.pad),
    { ...(st.chords ?? { space: 0.4 }), gain: 0.55 },
    { instrument: anew("chords") && st.chords ? st.chords.play : held },
  );
  put("bass", "Bass", "bass", cut(bass), st.bass ?? { gain: 0.8 }, {
    instrument: st.bass?.play ?? "round bass",
  });
  put(
    "drums",
    "Drums",
    "drums",
    drums,
    { ...st.drums, gain: Math.max(0.75, st.drums.gain) },
    { kit: st.kit },
  );
  if (noise) put("noise", noise.name, "noise", noise.clips, { gain: 0.35 });
  return {
    v: 1,
    name,
    seed: s.seed,
    bpm: s.bpm,
    swing: pace === 1 ? (groove?.swing ?? 0.5) : 0.5,
    metre: 4,
    beats,
    key: s.key,
    style,
    from: null,
    feeling: s.feeling,
    sections,
    sounds,
    tracks,
    master: { ...st.master, gain: 1 },
    credits: [],
  };
}

/** The chords of a score, bar by bar, for whatever is written over them. */
const chordsOf = (s: Score): Harmony[] =>
  Array.from({ length: s.bars }, (_, bar): Harmony => {
    const now = s.pad
      .filter((n) => n.at <= bar * 4 + 0.1 && n.at + n.beats > bar * 4 + 0.7)
      .map((n) => n.note)
      .sort((a, b) => a - b);
    const tones = [...new Set((now.length ? now : [57]).map((n) => n % 12))];
    const root = s.roots?.[bar] ?? (tones[0] as number);
    return { root, tones: [root, ...tones.filter((x) => x !== root)] };
  });

/**
 * New music that was written for a machine: every line of it is a section, with the
 * drums, the bass and the chords of the manner under its tune. Where the drums rest the
 * chords are held, and where they come back the filter opens and a hiss swells.
 */
function producedFrom(
  s: Score,
  lines: NonNullable<Score["lines"]>,
  style: string,
  name: string,
  o: Retake,
): Project {
  const st = mannerOf(style, o.parts);
  const chance = chanceFrom(s.seed);
  const given = o.parts?.drums ? grooveAt(o.parts.drums, s.bpm) : null;
  const { groove, pace } = given ?? {
    groove: s.drums ? (GROOVES[s.drums.groove] as Groove) : null,
    pace: 1 as const,
  };
  const key = parseKey(s.key) ?? { tonic: 0, minor: false };
  const scale = scaleOf({ root: key.tonic, minor: key.minor });
  const play = (r: Role): Playing => {
    const turn = o.turns?.[r] ?? 0;
    const own = turn ? chanceFrom(s.seed + turn * 7919) : chance;
    return { st, metre: 4, bpm: s.bpm, groove, pace, chance: own, seed: s.seed + turn, scale };
  };
  let at = 0;
  const sections = lines.map((x) => {
    const here = { ...x, at };
    at += x.beats;
    return here;
  });
  const cut = (notes: readonly StudioNote[], where: (x: Section) => boolean): Clip[] =>
    sections.filter(where).flatMap((x) => {
      const mine = notes
        .filter((n) => n.at >= x.at - 0.01 && n.at < x.at + x.beats - 0.01)
        .map((n) => ({ ...n, at: Math.max(0, n.at - x.at) }));
      const clip = { kind: "notes" as const, at: x.at, beats: x.beats, loop: x.beats };
      return mine.length ? [{ id: freshId("c"), ...clip, notes: mine }] : [];
    });
  type Section = (typeof sections)[number];

  // a chord that stays for two bars is struck once
  const harmony = chordsOf(s);
  const same = (a: Harmony, b?: Harmony) => a.tones.join() === b?.tones.join();
  const hold = harmony.every((c, i) => i % 2 === 0 || same(c, harmony[i - 1])) ? 2 : 1;
  const slow = harmony.filter((_, i) => i % hold === 0);
  const written = (r: "bass" | "chords") => {
    const by = play(r);
    return writtenOver(slow, 4 * hold, by, motif(by.chance, st.lead?.busy ?? 0.4))[r];
  };

  // where the next line is fuller the filter opens towards it
  const opens = sections.map((x, i) => (sections[i + 1]?.drums ?? 0) > x.drums + (x.drums ? 1 : 0));
  const tone = st.chords?.tone ?? 0;
  const moves = sections.flatMap((x, i): Move[] => [
    { at: x.at, to: opens[i] ? tone - 0.35 : tone },
    { at: x.at + x.beats - 0.05, to: opens[i] ? tone + 0.1 : tone },
  ]);
  const sounds: Record<string, Recipe> = {};
  const rises = groove ? sections.filter((_, i) => opens[i]) : [];
  if (rises.length)
    sounds.rise = {
      name: "hiss",
      source: "",
      semitones: 0,
      make: "noise",
      kind: "hiss",
      seconds: 12,
      seed: s.seed + 1,
    };
  const swell = Math.min(8, Math.floor((11 * s.bpm) / 60 / 4) * 4);

  const noise = noiseUnder(st, at, s.bpm, s.seed);
  if (noise) sounds.noise = noise.sound;
  const tracks: StudioTrack[] = [];
  const put = layer(tracks, style, o);
  const tune = st.lead ?? { gain: 0.5, echo: s.echo, space: 0.4, play: s.voice };
  const middle = s.lead.reduce((x, n) => x + n.note, 0) / Math.max(1, s.lead.length);
  const lift = st.lead?.sings ? 12 * Math.round((st.lead.sings - middle) / 12) : 0;
  put(
    "lead",
    "Tune",
    "lead",
    cut(
      s.lead.map((n) => ({ ...n, note: n.note + lift })),
      () => true,
    ),
    { ...tune, gain: Math.max(0.55, tune.gain) },
    { instrument: tune.play, pan: 0.1 },
  );
  // what is struck off the beat has nothing to lean on without one
  const struck = st.chords?.how === "stabs";
  if (st.chords)
    put(
      "chords",
      "Chords",
      "chords",
      cut(written("chords"), (x) => !struck || x.drums > 0),
      st.chords,
      { instrument: st.chords.play, moves: { tone: joined(moves) } },
    );
  if (!st.chords || struck)
    put(
      "held",
      "Chords, held",
      "chords",
      cut(s.pad, (x) => !st.chords || !x.drums),
      { gain: 0.5, space: 0.5, ...(st.chords ? { tone: Math.min(0, tone) } : {}) },
      { instrument: "warm pad" },
    );
  if (st.bass)
    put(
      "bass",
      "Bass",
      "bass",
      cut(written("bass"), (x) => x.bass),
      st.bass,
      {
        instrument: st.bass.play,
      },
    );
  if (groove)
    put(
      "drums",
      "Drums",
      "drums",
      sections.flatMap((x): Clip[] => {
        const hits = x.drums ? drumLoop(play("drums"), x.drums) : null;
        return hits
          ? [{ id: freshId("c"), kind: "drums", at: x.at, beats: x.beats, loop: 16, hits }]
          : [];
      }),
      st.drums,
      { kit: st.kit },
    );
  put(
    "rise",
    "Rise",
    "noise",
    rises.map((x) => ({
      id: freshId("c"),
      kind: "sound" as const,
      sound: "rise",
      at: x.at + x.beats - swell,
      beats: swell,
      from: 0,
      gain: 1,
      in: swell * 0.95,
      out: 0.04,
    })),
    { gain: 0.5, cut: 0.3, space: 0.3 },
  );
  if (noise) put("noise", noise.name, "noise", noise.clips, { gain: 0.35 });
  return {
    v: 1,
    name,
    seed: s.seed,
    bpm: s.bpm,
    swing: pace === 1 ? (groove?.swing ?? st.swing) : 0.5,
    metre: 4,
    beats: at,
    key: s.key,
    style,
    from: null,
    feeling: s.feeling,
    sections: sections.map((x) => ({ name: x.name, at: x.at, beats: x.beats })),
    sounds,
    tracks,
    master: { ...st.master, gain: 1 },
    credits: [],
  };
}

// ---- another take of one part

/** The parts a manner can lend another. */
export const LENT = ["drums", "bass", "chords", "lead", "noise"] as const satisfies readonly Role[];
export type Lent = (typeof LENT)[number];
export const isLent = (r: Role): r is Lent => (LENT as readonly Role[]).includes(r);

/** What makes a part of a manner that part, by whom it is played first: two manners with the same are one choice. */
function lends(style: string, r: Lent, bpm: number): string | null {
  const st = STYLES[style];
  if (!st) return null;
  if (r === "noise") return st.noise;
  if (r === "drums") {
    const g = grooveAt(style, bpm);
    return g && g.off < 0.06 ? `${st.kit}: ${GROOVE_NAMES.get(g.groove)}` : null;
  }
  const x = st[r];
  return x ? `${x.play}: ${"how" in x ? x.how : ""}` : null;
}
const GROOVE_NAMES = new Map(Object.entries(GROOVES).map(([k, g]) => [g, k]));

/** Which takes a piece is made of now, to make it again just so. */
export function takesOf(p: Project): Retake {
  const parts: Retake["parts"] = {};
  const turns: Retake["turns"] = {};
  for (const t of p.tracks) {
    if (t.as) parts[t.role] = t.as;
    if (t.turn) turns[t.role] = t.turn;
  }
  const wide = [...new Set(p.tracks.flatMap((t) => (t.wide ? [t.role] : [])))];
  return { parts, turns, ...(wide.length ? { wide } : {}) };
}

/** The manners whose drums, bass, chords, tune or noise would suit this piece, its own first, no two alike. */
export function mannersFor(p: Project, role: Role): string[] {
  if (!isLent(role)) return [];
  const own = p.style && STYLES[p.style] ? p.style : null;
  const names = own ? [own, ...Object.keys(STYLES).filter((x) => x !== own)] : Object.keys(STYLES);
  const seen = new Set<string>();
  const list = names.filter((x) => {
    const what = lends(x, role, p.bpm);
    if (!what || seen.has(what)) return false;
    seen.add(what);
    return true;
  });
  // going round it, no two neighbours are played by the same instrument while there is another
  const player = (x: string | undefined) => (x && lends(x, role, p.bpm)?.split(":")[0]) ?? "";
  const out = list.splice(0, 1);
  while (list.length) {
    const i = list.findIndex((x) => player(x) !== player(out[out.length - 1]));
    out.push(...list.splice(Math.max(0, i), 1));
  }
  return out;
}

/**
 * The next take of a part: drums, bass, chords and tune go round the manners
 * that suit it, with other notes each time; the recording goes on to its next
 * passage. A part the piece has not yet comes in all along it. Make the piece
 * again with this and `exchange` the part.
 */
export function nextTake(p: Project, role: Role): Retake {
  const { parts, turns, wide = [] } = takesOf(p);
  const there = p.tracks.find((t) => t.role === role);
  const list = mannersFor(p, role);
  const now = there ? (there.as ?? p.style) : null;
  const what = now && isLent(role) ? lends(now, role, p.bpm) : null;
  const at = now && isLent(role) ? list.findIndex((x) => lends(x, role, p.bpm) === what) : -1;
  const next = list[there ? (at + 1) % list.length : 0];
  return {
    parts: { ...parts, ...(next ? { [role]: next } : {}) },
    turns: { ...turns, [role]: (there?.turn ?? 0) + 1 },
    ...(there ? (wide.length ? { wide } : {}) : { wide: [...wide, role] }),
  };
}

const rootOf = (key: string) => NAMES.indexOf(key.split(" ")[0] as (typeof NAMES)[number]);

/** `q` moved up or down as `p` has been since it was made. */
function inKeyOf(p: Project, q: Project): Project {
  const [a, b] = [p.sounds.A, q.sounds.A];
  const by =
    a && b && a.source === b.source
      ? a.semitones - b.semitones
      : ((((rootOf(p.key) - rootOf(q.key)) % 12) + 18) % 12) - 6;
  return by ? transpose(q, by) : q;
}

/**
 * One part of `p` as `q` has it: the same piece made again. What a hand has set
 * on the part stays (how loud against how it was made, how far to a side), and
 * so do its cuts: a section that was taken out or doubled is so here too.
 */
function exchange(p: Project, q: Project, role: Role): Project {
  let from = inKeyOf(p, q);
  const same =
    p.sections.length === q.sections.length &&
    p.sections.every((s, i) => {
      const r = q.sections[i] as Project["sections"][number];
      return Math.abs(s.at - r.at) < 1e-6 && Math.abs(s.beats - r.beats) < 1e-6;
    });
  if (!same) {
    const met = new Map<string, number>();
    from = arranged(
      from,
      p.sections.flatMap((s, i) => {
        const nth = met.get(s.name) ?? 0;
        met.set(s.name, nth + 1);
        const named = q.sections.filter((x) => x.name === s.name);
        const r = (named[Math.min(nth, named.length - 1)] ??
          q.sections[Math.min(i, q.sections.length - 1)]) as Project["sections"][number];
        const out: [number, number][] = [];
        for (let x = 0; x < s.beats - 1e-6; x += r.beats)
          out.push([r.at, r.at + Math.min(r.beats, s.beats - x)]);
        return out;
      }),
    );
  }
  const theirs = from.tracks.filter((t) => t.role === role);
  if (!theirs.length) return p;
  const mine = p.tracks.filter((t) => t.role === role);

  const sounds = { ...p.sounds };
  const names = new Map<string, string>();
  const nameOf = (id: string) => {
    const has = names.get(id);
    if (has) return has;
    const r = from.sounds[id] as Recipe;
    const text = JSON.stringify(r);
    const twin = Object.entries(p.sounds).find(([, x]) => JSON.stringify(x) === text)?.[0];
    const name = twin ?? (Object.hasOwn(sounds, id) ? freshId(id) : id);
    sounds[name] = r;
    names.set(id, name);
    return name;
  };
  const laid = theirs.map((t, i): StudioTrack => {
    const old = mine.find((x) => x.id === t.id) ?? (theirs.length === 1 ? mine[i] : undefined);
    const clips = t.clips.map((c) => ({
      ...c,
      id: freshId("c"),
      ...(c.kind === "sound" ? { sound: nameOf(c.sound) } : {}),
    }));
    if (!old) return { ...t, clips };
    const loud = old.made ? Math.min(4, Math.max(0.1, old.gain / old.made)) : 1;
    return {
      ...t,
      id: old.id,
      clips,
      pan: old.pan,
      solo: old.solo,
      gain: Math.min(2, t.gain * loud),
    };
  });
  // at the place of the old one, so that nothing jumps about on the screen
  const place = p.tracks.findIndex((t) => t.role === role);
  const rest = p.tracks.filter((t) => t.role !== role);
  const before =
    place < 0 ? rest.length : p.tracks.slice(0, place).filter((t) => t.role !== role).length;
  const tracks = [...rest.slice(0, before), ...laid, ...rest.slice(before)];
  const used = new Set(
    tracks.flatMap((t) => t.clips.flatMap((c) => (c.kind === "sound" ? [c.sound] : []))),
  );
  return {
    ...p,
    ...(role === "drums" ? { swing: q.swing } : {}),
    tracks,
    sounds: Object.fromEntries(Object.entries(sounds).filter(([k]) => used.has(k) || k === "A")),
  };
}

/** What a hand has set on one piece, on the same piece made anew: what is silent, how loud, the tempo, the key, the bend. */
function carried(p: Project, made: Project): Project {
  const { bend } = p;
  const q = inKeyOf(p, made);
  return {
    ...q,
    name: p.name,
    bpm: p.bpm,
    ...(bend ? { bend } : {}),
    tracks: q.tracks.map((t) => {
      const old = p.tracks.find((x) => x.id === t.id);
      return old ? { ...t, mute: old.mute, solo: old.solo, pan: old.pan, gain: old.gain } : t;
    }),
  };
}

/**
 * A piece with some of its parts in another take. `make` makes the whole piece
 * again with it, by `remix` or `projectFrom`; of that only those parts are
 * taken. Another passage of the recording is another harmony, so there
 * everything is new but what a hand has set.
 */
export function retaken(
  p: Project,
  roles: readonly Role[],
  take: Retake,
  make: (take: Retake) => Project,
): Project {
  const q = make(take);
  const next = roles.includes("original")
    ? carried(p, q)
    : roles.reduce((now, r) => exchange(now, q, r), p);
  // what somebody asked to hear otherwise is what they want to hear
  return {
    ...next,
    tracks: next.tracks.map((t) => (roles.includes(t.role) && t.mute ? { ...t, mute: false } : t)),
  };
}

/** How a piece made from this recording may be passed on, and whom to name. */
export function creditsFor(t: Track): string[] {
  const l = parseLicence(t.licence.id);
  const who = [t.title, t.composer, t.performer && t.performer !== t.composer ? t.performer : ""]
    .filter(Boolean)
    .join(", ");
  const label = l?.label ?? t.licence.id;
  return [
    `${who}. ${label}. ${t.source}`,
    ...(label.includes("BY-SA")
      ? ["Share-alike: what is made from it carries the same licence."]
      : []),
  ];
}
