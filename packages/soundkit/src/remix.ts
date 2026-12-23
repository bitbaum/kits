/**
 * From a sentence to a track: which piece is meant, which manner, and a whole
 * arrangement of it. The recording is not played with a beat on top: its best
 * phrases are taken, put on a grid beat by beat, cut and turned, and the bass,
 * the chords and the tune are written from the notes that sound in it, so they
 * agree with it.
 *
 * Rules and a seed, no model: the same sentence and number make the same track.
 */
import type { Drum } from "./beat.js";
import { DRUMS, GROOVES, grooveBass, grooveHit, type Groove } from "./beat.js";
import type { Track } from "./catalogue.js";
import type { Score } from "./compose.js";
import type { Heard } from "./hear.js";
import { parseLicence } from "./licence.js";
import { layerOver } from "./match.js";
import { seeded } from "./order.js";
import {
  NAMES,
  PLAIN,
  cutBeats,
  freshId,
  repeatBeats,
  shiftKey,
  transpose,
  type Clip,
  type Fx,
  type Hit,
  type Knob,
  type Move,
  type Project,
  type Recipe,
  type Role,
  type StudioNote,
  type StudioTrack,
} from "./project.js";
import { STYLES, type Style } from "./styles.js";

const chanceFrom = (seed: number) => {
  let i = 0;
  return () => seeded(Math.imul(seed + 17, 2654435761) + i++ * 7919);
};
const fxOf = (x: Partial<Fx>): Fx => {
  const out = { ...PLAIN };
  for (const k of Object.keys(PLAIN) as Knob[]) if (x[k] !== undefined) out[k] = x[k] as number;
  return out;
};

// ---- what a sentence asks for

const plain = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[’`]/g, "'")
    .replace(/[^\p{L}\p{N}#&'-]+/gu, " ")
    .trim();
const ORDINALS: Record<string, string> = {
  first: "1",
  second: "2",
  third: "3",
  fourth: "4",
  fifth: "5",
  sixth: "6",
  seventh: "7",
  eighth: "8",
  ninth: "9",
  erste: "1",
  zweite: "2",
  dritte: "3",
  vierte: "4",
  funfte: "5",
  sechste: "6",
  siebte: "7",
  achte: "8",
  neunte: "9",
  ersten: "1",
  zweiten: "2",
  dritten: "3",
  vierten: "4",
  funften: "5",
  sechsten: "6",
  siebten: "7",
  achten: "8",
  neunten: "9",
  premiere: "1",
  deuxieme: "2",
  troisieme: "3",
  quatrieme: "4",
  cinquieme: "5",
  sixieme: "6",
  septieme: "7",
  huitieme: "8",
  neuvieme: "9",
  primera: "1",
  segunda: "2",
  tercera: "3",
  cuarta: "4",
  quinta: "5",
  sexta: "6",
  septima: "7",
  octava: "8",
  novena: "9",
  primeira: "1",
  terceira: "3",
  quarta: "4",
  setima: "7",
  oitava: "8",
  nona: "9",
  "1st": "1",
  "2nd": "2",
  "3rd": "3",
  "4th": "4",
  "5th": "5",
  "6th": "6",
  "7th": "7",
  "8th": "8",
  "9th": "9",
};
const JOINS = / (?:with|and|plus|x|meets|over|mit|und|avec|et|con|y|com|e) /;
/** Kinds of work, in the languages people ask in. Someone who says "the fifth sonata" may mean the symphony. */
/** Names a piece has in other languages, as the catalogue says it. */
const SAID: Record<string, string> = {
  mondscheinsonate: "moonlight",
  mondschein: "moonlight",
  luar: "moonlight",
  schwan: "swan",
  cygne: "swan",
  cisne: "swan",
  hiver: "winter",
  invierno: "winter",
  inverno: "winter",
  kanon: "canon",
  turkischer: "turkish",
  turque: "turkish",
  turca: "turkish",
  marsch: "march",
  marche: "march",
  marcha: "march",
  nocturno: "nocturne",
  noturno: "nocturne",
  regentropfen: "raindrop",
};
const WORKS: Record<string, string> = Object.fromEntries(
  (
    [
      ["symphony", "symphony symphonie sinfonie sinfonia"],
      ["sonata", "sonata sonate"],
      ["concerto", "concerto konzert concierto"],
      ["quartet", "quartet quartett quatuor cuarteto quarteto"],
    ] as const
  ).flatMap(([k, l]) => l.split(" ").map((w) => [w, k])),
);
const FILLER = new Set(
  "a an the of in on to for and or with my me us our i we want would like please make create do give produce remix rework version edit cover flip turn into sound sounds sounding like style styled manner way la le les der die das ein eine von zu im wie mach mache aus stil de du des un une et en el los las una y con como estilo haz hazme do da dos das um uma e com faz no number nr n op track song piece music tune something some it its this that as if by from together both mash mashup mix combine einen einem eines dem den von vom zum zur bitte zusammen mische einmal ma mon mes du au aux fais ensemble avec comme maniere facon un hazme juntas juntos del al remezcla remezclar remixar juntas como".split(
    " ",
  ),
);

export type Idea = {
  style: string | null;
  /** The piece meant, and the next likely ones; empty when none was named. */
  tracks: Track[];
  /** The other piece of "this with that", when two are named. */
  second: Track | null;
  /** True when the sentence names something no piece here answers to. */
  unsure: boolean;
  /** The words that were not about the style. */
  rest: string;
};

/** "make a remix of the fifth sonata a la boards of canada". `more` adds names for styles in other languages. */
export function readIdea(
  text: string,
  tracks: readonly Track[],
  more: Record<string, string> = {},
): Idea {
  let s = ` ${plain(text)} `;
  const names: [string, string][] = Object.entries(STYLES).flatMap(([k, v]) =>
    [k, ...v.called].map((n): [string, string] => [plain(n), k]),
  );
  names.push(["drumnbass", "liquid drum and bass"], ["rhythmnsound", "dub techno"]);
  for (const [n, k] of Object.entries(more)) if (STYLES[k]) names.push([plain(n), k]);
  names.sort((a, b) => b[0].length - a[0].length);
  let style: string | null = null;
  for (const [n, k] of names)
    if (s.includes(` ${n} `)) {
      style ??= k;
      s = s.replace(` ${n} `, " ");
      // a second style word ("dub techno, dark") only helps to say it: the longest won
    }
  const asked = s
    .split(" ")
    .filter((w) => w && !FILLER.has(w))
    .map((w) => ORDINALS[w] ?? WORKS[w] ?? SAID[w] ?? w);
  if (!asked.length) return { style, tracks: [], second: null, unsure: false, rest: "" };
  // "this with that": both halves must name a piece clearly, or it is one title with a joining word in it
  const halves = s.split(JOINS);
  if (halves.length === 2) {
    const [a, b] = halves.map((x) => readIdea(x, tracks)) as [Idea, Idea];
    if (a.tracks[0] && b.tracks[0] && !a.unsure && !b.unsure && a.tracks[0].id !== b.tracks[0].id)
      return { ...a, style, second: b.tracks[0], rest: asked.join(" ") };
  }
  const words = tracks.map((t) => {
    const l = plain(
      [
        t.title,
        t.work,
        t.composer,
        t.performer,
        ...(t.instruments ?? []),
        t.id.replace(/-/g, " "),
      ].join(" "),
    ).replace(/['#-]/g, " ");
    return new Set(l.split(/\s+/).map((w) => ORDINALS[w] ?? WORKS[w] ?? w));
  });
  const titles = tracks.map((t) => new Set(plain(t.title).split(" ")));
  const rare = (w: string) =>
    Math.log(1 + tracks.length / (1 + words.filter((l) => l.has(w)).length));
  const near = (w: string, l: Set<string>) => {
    if (l.has(w)) return 1;
    if (w.length < 4) return 0;
    for (const x of l) {
      if (x.length < 4) continue;
      if (x.startsWith(w) || w.startsWith(x)) return 0.8;
      if (Math.abs(x.length - w.length) <= 1 && slips(x, w) <= (w.length > 6 ? 2 : 1)) return 0.7;
    }
    return 0;
  };
  const forms = new Set(Object.values(WORKS));
  const kind = (w: string) => forms.has(w);
  const number = asked.find((w) => /^\d$/.test(w));
  const numbered = tracks.map(
    (t) =>
      new Set(
        [...plain(`${t.title} ; ${t.work}`).matchAll(/(\p{L}+) (?:(?:no|nr) )?(\d)(?= |$)/gu)]
          .filter((m) => kind(WORKS[m[1] as string] ?? ""))
          .map((m) => m[2] as string),
      ),
  );
  const scored = tracks
    .map((t, i) => {
      let score = 0;
      let hit = 0;
      for (const w of asked) {
        const n = near(w, words[i] as Set<string>);
        score += n * rare(w);
        // a word of the title says more than the same word among the instruments
        if (n === 1 && (titles[i] as Set<string>).has(w)) score += 0.15 * rare(w);
        if (n) hit++;
        else if (kind(w) && numbered[i]?.has(number ?? "")) score += 0.5 * rare(w);
      }
      // "the fifth": the one that is number five of its kind, not the fifth of a set
      if (number && hit && numbered[i]?.has(number)) score += 0.6 * rare(number);
      return { t, score, hit };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score);
  const best = scored[0];
  const all = asked.reduce((a, w) => a + rare(w), 0);
  return {
    style,
    tracks: scored.slice(0, 5).map((x) => x.t),
    second: null,
    // asked for a sonata and only the symphony is here: play it, but say so
    unsure:
      !best ||
      best.score < all * 0.55 ||
      asked.some((w) => kind(w) && !(words[tracks.indexOf(best.t)] as Set<string>).has(w)),
    rest: asked.join(" "),
  };
}

function slips(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++)
      next[j] = Math.min(
        (row[j] as number) + 1,
        (next[j - 1] as number) + 1,
        (row[j - 1] as number) + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    row = next;
  }
  return row[b.length] as number;
}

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
const FORMS: Record<Style["form"], Part[]> = {
  song: [
    part("Intro", 1, "far", 0, "o"),
    part("Tune", 1, "A", 0, "oc"),
    part("Beat", 1, "A", 1, "b"),
    part("Full", 2, "A", 2, "bcl"),
    part("Other side", 1, "B", 2, "bc"),
    part("Break", 1, "far", 0, "oc"),
    part("Cut up", 1, "chop", 3, "bc"),
    part("Everything", 2, "A", 3, "bclo"),
    part("Outro", 1, "far", 0, "oc"),
  ],
  club: [
    part("Intro", 1, "far", 0, "oc"),
    part("Beat", 1, null, 1, "o"),
    part("Build", 1, "chop", 1, "c"),
    part("Drop", 2, "chop", 3, "bc"),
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

type Harmony = { root: number; tones: number[] }; // per bar: the bass, and the classes that sound, strongest first

/** The bars of a phrase as harmony, already moved by the style's shift. */
function harmonyOf(h: Heard, from: number, beats: number, shift: number): Harmony[] {
  const out: Harmony[] = [];
  for (let b = 0; b < beats; b += h.metre) {
    const sum = new Array<number>(12).fill(0);
    const lows = new Array<number>(12).fill(0);
    for (let i = b; i < b + h.metre; i++) {
      const at = Math.min(h.chroma.length - 1, from + i);
      (h.chroma[at] as number[]).forEach((x, k) => (sum[k] = (sum[k] as number) + x));
      lows[h.low[at] as number] = (lows[h.low[at] as number] as number) + (i === b ? 1.6 : 1);
    }
    const top = Math.max(...sum) || 1;
    // the chord that explains most of what sounds, the bass counting extra
    let best: number[] = [0, 4, 7];
    let score = -Infinity;
    for (let r = 0; r < 12; r++)
      for (const shape of [
        [0, 4, 7],
        [0, 3, 7],
        [0, 3, 6],
      ]) {
        const t = shape.map((x) => (r + x) % 12);
        const s =
          t.reduce((a, x) => a + (sum[x] as number) / top, 0) -
          0.34 * sum.reduce((a, x, k) => a + (t.includes(k) ? 0 : x / top), 0) +
          (0.3 * (lows[r] as number)) / h.metre -
          (shape[2] === 6 ? 0.25 : 0);
        if (s > score) {
          score = s;
          best = t;
        }
      }
    const deep = lows.indexOf(Math.max(...lows));
    // a seventh or a ninth only where the recording itself has it
    const more = sum
      .map((x, k) => ({ x: x / top, k }))
      .filter(({ x, k }) => x > 0.72 && !best.includes(k))
      .sort((a, b) => b.x - a.x)
      .slice(0, 1);
    const move = (k: number) => (((k + shift) % 12) + 12) % 12;
    out.push({
      root: move(best.includes(deep) ? deep : (best[0] as number)),
      tones: [...best, ...more.map((m) => m.k)].map(move),
    });
  }
  return out;
}

/** Each chord near the hands' last place. */
function voiced(chords: Harmony[], middle = 60): number[][] {
  let hands: number[] = [];
  return chords.map(({ tones }) => {
    const centre = hands.length ? hands.reduce((a, b) => a + b, 0) / hands.length : middle;
    const aim = (centre * 2 + middle) / 3;
    hands = [...new Set(tones)].map((t, i) => {
      const goal = aim + (i - (tones.length - 1) / 2) * 4;
      return t + 12 * Math.round((goal - t) / 12);
    });
    return (hands = [...new Set(hands)].sort((a, b) => a - b));
  });
}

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
};

/** A whole arrangement from a heard recording. */
export function remix(o: RemixOptions): Project {
  const st = STYLES[o.style];
  if (!st) throw new Error(`no style called ${o.style}`);
  const h = o.heard;
  const chance = chanceFrom(o.seed);
  const pick = <T>(l: readonly T[]): T => l[Math.floor(chance() * l.length)] as T;
  const shift = pick(st.shift);
  const metre = h.metre;

  // the tempo: the style's, bent towards the recording's, so that it is stretched as little as can be
  const [slow, fast] = st.bpm;
  let bpm = slow + (fast - slow) * (0.3 + chance() * 0.4);
  let per = 1;
  let least = Infinity;
  for (const k of [0.5, 1, 2, 4]) {
    const near = Math.min(fast, Math.max(slow, h.bpm * k));
    const bend =
      Math.abs(Math.log2(near / (h.bpm * k))) + (k === 4 ? 0.35 : 0) + (k === 0.5 ? 0.3 : 0);
    if (bend < least) {
      least = bend;
      per = k;
      bpm = near;
    }
  }
  bpm = Math.round(bpm * 2) / 2;

  const phrases = h.phrases.length ? h.phrases : [{ from: 0, beats: 4, score: 0 }];
  const A = phrases[0] as Heard["phrases"][number];
  const B = phrases[1 + Math.floor(chance() * Math.min(2, phrases.length - 1))] ?? A;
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
  const form = FORMS[st.form];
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
    semitones: shift - (chance() < 0.4 ? 12 : 0),
    make: "cloud",
    from: mk[0] as number,
    to: mk[mk.length - 1] as number,
    beats: cloudBeats,
    seed: o.seed,
  };
  if (st.noise)
    sounds.noise = {
      name: st.noise,
      source: "",
      semitones: 0,
      make: "noise",
      kind: st.noise,
      seconds: 12,
      seed: o.seed,
    };

  const groove = st.grooves.length ? (GROOVES[pick(st.grooves)] as Groove) : null;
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
  const idea = motif(chance, st.lead?.busy ?? 0.4);
  const written = { A: parts(chordsA), B: parts(chordsB) };
  function parts(chords: Harmony[]) {
    const len = chords.length * barBeats;
    const hands = voiced(chords, st?.chords?.play === "stab" ? 57 : 61);
    const bass: StudioNote[] = [];
    const chordNotes: StudioNote[] = [];
    const lead: StudioNote[] = [];
    const bars = Math.max(1, Math.round(len / metre));
    for (let bar = 0; bar < bars; bar++) {
      const at = bar * metre;
      const i = Math.min(chords.length - 1, Math.floor(at / barBeats + 1e-6));
      const c = chords[i] as Harmony;
      const fresh = !bar || i !== Math.floor((at - metre) / barBeats + 1e-6);
      const root = 24 + ((c.root + 5) % 12) + 7; // B0 to Bb1 lifted into 31–42
      const how = st?.bass?.how;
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
        for (let s = 0; s < metre * 4; s++) {
          const hit = grooveBass(groove, ((bar % 2) * 16 + s) % 32);
          if (!hit) continue;
          // the fifth only where it belongs to the harmony
          const up =
            hit.semitones === 7 && !c.tones.includes((c.root + 7) % 12) ? 12 : hit.semitones;
          bass.push({
            at: at + s / 4,
            beats: Math.min(hit.steps / 4, metre - s / 4) * 0.94,
            note: root + up,
            loud: 0.85,
          });
        }
      const hand = hands[i] as number[];
      const ch = st?.chords?.how;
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
            : ([[0.75, 2.5], [1.5, 3.25], [0.5, 1.5, 3.75], [1.75]][
                (o.seed + bar) % 4
              ] as number[]);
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

  const beatsOf = [null, drumLoop(1), drumLoop(2), drumLoop(3)] as (Hit[] | null)[];
  function drumLoop(level: 1 | 2 | 3): Hit[] | null {
    if (!groove) return null;
    const hits: Hit[] = [];
    const lean = () => ((chance() - 0.35) * st!.loose * bpm) / 60000;
    for (let bar = 0; bar < 4; bar++)
      for (let s = 0; s < metre * 4; s++)
        for (const drum of DRUMS) {
          let v = grooveHit(groove, drum, ((bar % 2) * 16 + s) % 32);
          const backbone = drum === "kick" || drum === "snare" || drum === "clap";
          if (
            level === 1 &&
            !(drum === "hat" || drum === "kick" || drum === "rim" || drum === "ride")
          )
            v = 0;
          if (level === 1 && drum === "kick" && st!.form !== "club" && s % 4) v = 0;
          if (level === 3 && !v && drum === "hat" && s % 2 && chance() < 0.4) v = 0.3;
          if (level === 3 && !v && drum === "rim" && s % 4 === 3 && chance() < 0.3) v = 0.4;
          // the last bar of four turns round
          if (level > 1 && bar === 3 && s >= metre * 4 - 4) {
            if (drum === "snare" && chance() < 0.45) v = Math.max(v, 0.35 + 0.15 * (s % 4));
            if (drum === "open" && s === metre * 4 - 2) v = 0.6;
          }
          if (!v) continue;
          const at = bar * metre + s / 4 + (backbone && s % 4 === 0 ? 0 : lean());
          hits.push({
            drum,
            at: Math.max(0, at),
            loud: Math.min(1, Math.max(0.08, v * (0.86 + chance() * 0.2))),
          });
        }
    return hits.sort((a, b) => a.at - b.at);
  }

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
    if (p.lead && st.lead && w.lead.length)
      add("lead", { kind: "notes", at, beats, loop: w.len, notes: w.lead });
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

  if (st.noise)
    for (let x = 0; x < total - 0.01;) {
      const len = Math.min(total - x, (12 * bpm) / 60 - 0.5);
      add("noise", {
        kind: "sound",
        sound: "noise",
        at: x,
        beats: len,
        from: 0,
        gain: 1,
        in: x ? 0.25 : 2,
        out: total - x - len < 0.01 ? 4 : 0.25,
      });
      x += len;
    }
  const tracks: StudioTrack[] = [];
  const put = (
    id: string,
    name: string,
    role: Role,
    list: Clip[],
    x: Partial<Fx> & { gain: number },
    more: Partial<StudioTrack> = {},
  ) => {
    if (list.length)
      tracks.push({
        id,
        name,
        role,
        gain: x.gain,
        pan: 0,
        mute: false,
        solo: false,
        fx: fxOf(x),
        clips: list,
        ...more,
      });
  };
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
  put(
    "noise",
    { crackle: "Crackle", hiss: "Tape hiss", rain: "Rain" }[st.noise ?? "hiss"],
    "noise",
    clips.noise,
    { gain: 0.35 },
  );
  if (!clips.cloud.length) delete sounds.cloud;
  if (![...clips.original, ...far].some((c) => c.kind === "sound" && c.sound === "B"))
    delete sounds.B;

  return {
    v: 1,
    name: `${o.source.title}${o.over ? ` × ${o.over.source.title}` : ""} (${o.style})`,
    seed: o.seed,
    bpm,
    swing: st.swing,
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

function motif(chance: () => number, busy: number) {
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

/** A score from `compose` as a project in a style: new music that can be opened, changed and mixed like a remix. */
export function projectFrom(s: Score, style: string, name: string): Project {
  const st = STYLES[style];
  if (!st) throw new Error(`no style called ${style}`);
  const chance = chanceFrom(s.seed);
  const beats = s.bars * 4;
  const quarter = Math.max(16, Math.round(beats / 8 / 16) * 16);
  const groove = s.drums
    ? (GROOVES[s.drums.groove] as Groove)
    : st.grooves.length
      ? (GROOVES[st.grooves[0] as string] as Groove)
      : null;
  const sections = Array.from(
    { length: Math.ceil(beats / quarter) },
    (_, i, a = Math.ceil(beats / quarter)) => ({
      name: i === 0 ? "Intro" : i === a - 1 ? "Outro" : i % 4 === 3 ? "Break" : `Part ${i}`,
      at: i * quarter,
      beats: Math.min(quarter, beats - i * quarter),
    }),
  );
  const cut = (
    notes: readonly { at: number; beats: number; note: number; loud: number }[],
  ): Clip[] =>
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
  const bassNotes = s.bass.length
    ? s.bass
    : s.pad.length && groove
      ? Array.from({ length: s.bars }, (_, bar) => {
          const now = s.pad
            .filter((n) => n.at <= bar * 4 + 0.1 && n.at + n.beats > bar * 4 + 0.5)
            .map((n) => n.note);
          const root = 31 + ((((Math.min(...(now.length ? now : [57])) - 31) % 12) + 12) % 12);
          return Array.from({ length: 16 }, (_, k) => ({
            k,
            hit: grooveBass(groove, (bar % 2) * 16 + k),
          })).flatMap(({ k, hit }) =>
            hit
              ? [
                  {
                    at: bar * 4 + k / 4,
                    beats: Math.min(hit.steps / 4, 4 - k / 4) * 0.94,
                    note: root + (hit.semitones === 7 ? 0 : hit.semitones),
                    loud: 0.85,
                  },
                ]
              : [],
          );
        }).flat()
      : [];
  const playing = (x: { name: string }) =>
    x.name !== "Intro" && x.name !== "Outro" && x.name !== "Break";
  const hits = (thick: boolean): Hit[] =>
    groove
      ? Array.from({ length: 64 }, (_, k) => k).flatMap((k) =>
          DRUMS.flatMap((drum: Drum) => {
            let v = grooveHit(groove, drum, k % 32);
            if (thick && !v && drum === "hat" && k % 2 && chance() < 0.4) v = 0.3;
            if (k >= 60 && drum === "snare" && chance() < 0.4) v = Math.max(v, 0.5);
            return v
              ? [
                  {
                    drum,
                    at: Math.max(
                      0,
                      k / 4 + (k % 4 ? ((chance() - 0.35) * st.loose * s.bpm) / 60000 : 0),
                    ),
                    loud: Math.min(1, v * (0.86 + chance() * 0.2)),
                  },
                ]
              : [];
          }),
        )
      : [];
  const drums: Clip[] = groove
    ? sections.filter(playing).map((x, i) => ({
        id: freshId("c"),
        kind: "drums",
        at: x.at,
        beats: x.beats,
        loop: 16,
        hits: hits(i > 2),
      }))
    : [];
  const sounds: Record<string, Recipe> = {};
  const noise: Clip[] = [];
  if (st.noise) {
    sounds.noise = {
      name: st.noise,
      source: "",
      semitones: 0,
      make: "noise",
      kind: st.noise,
      seconds: 12,
      seed: s.seed,
    };
    for (let x = 0; x < beats - 0.01;) {
      const len = Math.min(beats - x, (12 * s.bpm) / 60 - 0.5);
      noise.push({
        id: freshId("c"),
        kind: "sound",
        sound: "noise",
        at: x,
        beats: len,
        from: 0,
        gain: 1,
        in: x ? 0.25 : 2,
        out: 0.25,
      });
      x += len;
    }
  }
  const tracks: StudioTrack[] = [];
  const put = (
    id: string,
    label: string,
    role: Role,
    list: Clip[],
    x: Partial<Fx> & { gain: number },
    more: Partial<StudioTrack>,
  ) => {
    if (list.length)
      tracks.push({
        id,
        name: label,
        role,
        gain: x.gain,
        pan: 0,
        mute: false,
        solo: false,
        fx: fxOf(x),
        clips: list,
        ...more,
      });
  };
  const tune = st.lead ?? { gain: 0.5, echo: s.echo, space: 0.4 };
  put(
    "lead",
    "Tune",
    "lead",
    cut(s.lead),
    { ...tune, gain: Math.max(0.55, tune.gain) },
    { instrument: s.voice },
  );
  put(
    "chords",
    "Chords",
    "chords",
    cut(s.pad),
    { ...(st.chords ?? { space: 0.4 }), gain: 0.55 },
    { instrument: st.chords && st.chords.how !== "stabs" ? st.chords.play : "warm pad" },
  );
  put(
    "bass",
    "Bass",
    "bass",
    cut(
      bassNotes.filter(
        (n) =>
          s.bass.length ||
          sections.some((x) => playing(x) && n.at >= x.at && n.at < x.at + x.beats),
      ),
    ),
    st.bass ?? { gain: 0.8 },
    { instrument: st.bass?.play ?? "round bass" },
  );
  put(
    "drums",
    "Drums",
    "drums",
    drums,
    { ...st.drums, gain: Math.max(0.75, st.drums.gain) },
    { kit: st.kit },
  );
  put(
    "noise",
    { crackle: "Crackle", hiss: "Tape hiss", rain: "Rain" }[st.noise ?? "hiss"],
    "noise",
    noise,
    { gain: 0.35 },
    {},
  );
  return {
    v: 1,
    name,
    seed: s.seed,
    bpm: s.bpm,
    swing: groove?.swing ?? 0.5,
    metre: 4,
    beats,
    key: s.key,
    style,
    from: null,
    sections,
    sounds,
    tracks,
    master: { ...st.master, gain: 1 },
    credits: [],
  };
}

// ---- changing it by saying so

const PARTS: [Role, string[]][] = [
  [
    "drums",
    [
      "drums",
      "drum",
      "beat",
      "beats",
      "percussion",
      "rhythm",
      "schlagzeug",
      "trommeln",
      "batterie",
      "rythme",
      "bateria",
      "ritmo",
      "tambores",
    ],
  ],
  ["bass", ["bass", "bassline", "low end", "basse", "bajo", "baixo"]],
  [
    "chords",
    [
      "chords",
      "chord",
      "pads",
      "pad",
      "harmony",
      "synths",
      "synth",
      "strings",
      "akkorde",
      "accords",
      "nappes",
      "acordes",
    ],
  ],
  ["lead", ["melody", "lead", "tune", "melodie", "melodia", "solo"]],
  [
    "original",
    [
      "original",
      "recording",
      "sample",
      "samples",
      "piano",
      "piece",
      "source",
      "aufnahme",
      "enregistrement",
      "grabacion",
      "gravacao",
      "cello",
      "violin",
      "voice",
      "voices",
      "choir",
      "guitar",
      "harp",
    ],
  ],
  [
    "noise",
    [
      "noise",
      "crackle",
      "hiss",
      "rain",
      "vinyl",
      "knistern",
      "rauschen",
      "craquement",
      "ruido",
      "chiado",
    ],
  ],
  ["cloud", ["cloud", "drone", "texture", "wash", "held sound", "wolke", "nuage", "nube", "nuvem"]],
];
const LESS = [
  "less",
  "quieter",
  "softer",
  "lower",
  "weniger",
  "leiser",
  "moins",
  "menos",
  "turn down",
  "down",
];
const MORE = [
  "more",
  "louder",
  "stronger",
  "bigger",
  "harder",
  "up",
  "mehr",
  "lauter",
  "plus",
  "mas",
  "mais",
  "turn up",
];
const NONE = [
  "no",
  "without",
  "remove",
  "kill",
  "drop the",
  "take out",
  "mute",
  "delete",
  "ohne",
  "kein",
  "keine",
  "sans",
  "sin",
  "sem",
];
const ONLY = ["only", "just", "solo", "nur", "seulement", "solo el", "apenas"];
const BACK = [
  "add",
  "bring back",
  "unmute",
  "with",
  "put back",
  "mit",
  "avec",
  "con",
  "com",
  "ajoute",
  "fuge",
];
const has = (s: string, l: readonly string[]) => l.some((w) => s.includes(` ${plain(w)} `));

export type Changed = {
  project: Project;
  /** What was done, as keys an app can translate, with a value or two. */ did: {
    what: string;
    name?: string;
    value?: number;
  }[];
  style?: string;
};

/** "no drums in it, slower, darker, more echo on the piano, longer". Each part of the sentence is one wish. */
export function changeByWords(p: Project, text: string): Changed {
  const done: Changed["did"] = [];
  let now = p;
  let style: string | undefined;
  const knob = (roles: Role[] | null, k: Knob, by: number) => {
    now = {
      ...now,
      tracks: now.tracks.map((t) => {
        if (
          roles
            ? !roles.includes(t.role)
            : t.role === "noise" ||
              ((k === "echo" || k === "space" || k === "crush") &&
                (t.role === "bass" || t.role === "drums"))
        )
          return t;
        const low = k === "tone" ? -1 : 0;
        const go = (v: number) => Math.min(1, Math.max(low, v + by));
        const moved = t.moves?.[k];
        return {
          ...t,
          fx: { ...t.fx, [k]: go(t.fx[k]) },
          ...(moved
            ? { moves: { ...t.moves, [k]: moved.map((m) => ({ ...m, to: go(m.to) })) } }
            : {}),
        };
      }),
    };
  };
  const wishes = text
    .replace(/\b(drum|rhythm)( and | & |&|n)(bass|sound)\b/giu, "$1n$3")
    .split(/[,;.!?\n]|\b(?:and|but|then|und|aber|dann|et|mais|puis|y|pero|e)\b/iu)
    .map((x) => ` ${plain(x)} `)
    .filter((x) => x.trim());
  for (const w of wishes) {
    const before = done.length;
    const roles = PARTS.filter(([, n]) => has(w, n))
      .map(([r]) => r)
      .filter((r) => now.tracks.some((t) => t.role === r));
    const lot = has(w, [
      "much",
      "a lot",
      "lots",
      "way",
      "very",
      "viel",
      "beaucoup",
      "mucho",
      "muito",
    ])
      ? 1.8
      : has(w, [
            "a little",
            "a bit",
            "slightly",
            "little",
            "etwas",
            "un peu",
            "un poco",
            "um pouco",
          ])
        ? 0.5
        : 1;
    const tempo = /\b(\d{2,3}) ?(bpm|beats)\b/.exec(w);
    if (tempo) {
      const bpm = Math.min(220, Math.max(40, Number(tempo[1])));
      now = { ...now, bpm };
      done.push({ what: "tempo", value: bpm });
      continue;
    }
    if (has(w, ["slower", "slow", "langsamer", "plus lent", "mas lento", "mais lento"])) {
      now = { ...now, bpm: Math.max(40, Math.round(now.bpm * (1 - 0.08 * lot))) };
      done.push({ what: "slower", value: now.bpm });
    } else if (
      has(w, [
        "faster",
        "fast",
        "quicker",
        "schneller",
        "plus vite",
        "plus rapide",
        "mas rapido",
        "mais rapido",
      ])
    ) {
      now = { ...now, bpm: Math.min(220, Math.round(now.bpm * (1 + 0.08 * lot))) };
      done.push({ what: "faster", value: now.bpm });
    }
    if (
      has(w, [
        "pitch up",
        "key up",
        "higher",
        "hoher",
        "plus haut",
        "mas agudo",
        "mais agudo",
        "mas alto",
      ])
    ) {
      now = transpose(now, Math.max(1, Math.round(2 * lot)));
      done.push({ what: "higher", name: now.key });
    } else if (
      !roles.length &&
      has(w, [
        "pitch down",
        "key down",
        "lower",
        "deeper",
        "tiefer",
        "plus bas",
        "plus grave",
        "mas grave",
        "mais grave",
      ])
    ) {
      now = transpose(now, -Math.max(1, Math.round(2 * lot)));
      done.push({ what: "lower", name: now.key });
    }
    const wants: [string, Knob, number, string[]][] = [
      [
        "darker",
        "tone",
        -0.22,
        [
          "darker",
          "dark",
          "duller",
          "muffled",
          "underwater",
          "dunkler",
          "plus sombre",
          "mas oscuro",
          "mais escuro",
          "warmer",
          "warm",
          "warmer",
        ],
      ],
      [
        "brighter",
        "tone",
        0.2,
        [
          "brighter",
          "bright",
          "clearer",
          "heller",
          "plus clair",
          "plus brillant",
          "mas claro",
          "mais claro",
        ],
      ],
      [
        "dirtier",
        "drive",
        0.25,
        [
          "dirtier",
          "dirty",
          "distorted",
          "distort",
          "distortion",
          "crunchy",
          "gritty",
          "rougher",
          "schmutziger",
          "verzerrt",
          "distorsion",
          "saturado",
          "sujo",
        ],
      ],
      [
        "cleaner",
        "drive",
        -0.3,
        ["cleaner", "clean", "sauberer", "plus propre", "mas limpio", "mais limpo"],
      ],
      ["echo", "echo", 0.28, ["echo", "echoes", "delay", "eco"]],
      [
        "space",
        "space",
        0.28,
        [
          "space",
          "reverb",
          "spacious",
          "wider",
          "bigger room",
          "far away",
          "dreamy",
          "dreamier",
          "hall",
          "raum",
          "espace",
          "espacio",
          "espaco",
        ],
      ],
      ["dry", "space", -0.35, ["dry", "drier", "closer", "intimate", "trocken", "seco"]],
      [
        "wobble",
        "wow",
        0.3,
        ["wobble", "wobbly", "warped", "tape", "seasick", "detuned", "drunk", "leiern", "ondulant"],
      ],
      ["crushed", "crush", 0.3, ["crushed", "bitcrushed", "lo-fi", "8-bit", "8 bit", "digital"]],
      ["pumping", "duck", 0.35, ["pump", "pumping", "sidechain", "breathing", "pumpen"]],
    ];
    for (const [what, k, by, called] of wants)
      if (has(w, called)) {
        const neg = has(w, NONE) || has(w, LESS);
        knob(roles.length ? roles : null, k, by * lot * (neg ? -1 : 1));
        done.push({ what: neg ? `less ${what}` : what, ...(roles[0] ? { name: roles[0] } : {}) });
      }
    if (
      has(w, ["shorter", "kurzer", "plus court", "mas corto", "mais curto"]) &&
      now.sections.length > 3
    ) {
      const s = now.sections[Math.floor(now.sections.length / 2)] as Project["sections"][number];
      now = cut_(now, s.at, s.at + s.beats, false);
      done.push({ what: "shorter" });
    } else if (has(w, ["longer", "extend", "langer", "plus long", "mas largo", "mais longo"])) {
      const s = [...now.sections].sort((a, b) => thick(now, b) - thick(now, a))[0];
      if (s) now = cut_(now, s.at, s.at + s.beats, true);
      done.push({ what: "longer" });
    }
    if (done.length === before && roles.length) {
      const set = (by: (t: StudioTrack) => StudioTrack) =>
        (now = { ...now, tracks: now.tracks.map((t) => (roles.includes(t.role) ? by(t) : t)) });
      if (has(w, ONLY)) {
        now = {
          ...now,
          tracks: now.tracks.map((t) => ({ ...t, solo: false, mute: !roles.includes(t.role) })),
        };
        done.push({ what: "only", name: roles[0] as string });
      } else if (has(w, NONE)) {
        set((t) => ({ ...t, mute: true }));
        done.push({ what: "without", name: roles[0] as string });
      } else if (has(w, LESS)) {
        set((t) => ({ ...t, gain: t.gain * (1 - 0.3 * Math.min(2, lot)) }));
        done.push({ what: "less", name: roles[0] as string });
      } else if (has(w, MORE)) {
        set((t) => ({ ...t, mute: false, gain: Math.min(2, t.gain * (1 + 0.3 * lot)) }));
        done.push({ what: "more", name: roles[0] as string });
      } else if (has(w, BACK)) {
        set((t) => ({ ...t, mute: false }));
        done.push({ what: "with", name: roles[0] as string });
      }
    }
    if (done.length === before) {
      const other = readIdea(w, []).style;
      if (other) {
        style = other;
        done.push({ what: "style", name: other });
      }
    }
  }
  return { project: now, did: done, ...(style ? { style } : {}) };
}
const cut_ = (p: Project, a: number, z: number, twice: boolean) =>
  twice ? repeatBeats(p, a, z) : cutBeats(p, a, z);
const thick = (p: Project, s: { at: number; beats: number }) =>
  p.tracks.filter(
    (t) => !t.mute && t.clips.some((c) => c.at < s.at + s.beats && c.at + c.beats > s.at),
  ).length;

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
