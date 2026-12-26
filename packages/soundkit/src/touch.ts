/**
 * Changing a piece by saying so: "add drum and bass beats", "slowed, with
 * echo", "distort it a little", "no beat".
 *
 * Like `readWish`, a plain word list: at once, offline, and honest about the
 * words it did not know. A language model fills the same `Touch`, and
 * `applyTouch` carries it out either way.
 */
import type { Track } from "./catalogue.js";
import { BEAT_LEVEL, GROOVES, grooveFor, type Beat } from "./beat.js";
import type { Control } from "./controls.js";
import type { Deck } from "./deck.js";
import type { Desk } from "./desk.js";
import { folded } from "./letters.js";
import { EFFECTS, MOTIONS, type DeckState, type Effect, type Mixer } from "./mixer.js";
import { PADS, type Pad, heldFor, slowedTo } from "./pads.js";
import { STYLES } from "./styles.js";

export type Touch = {
  /** A groove's name; true = whichever fits; false = no beat. */
  beat?: string | boolean;
  bpm?: number;
  bass?: boolean;
  /**
   * 0 to 1, and 0 takes one off. Below 0 is less of what is there by that share, here and
   * for pads and motions: `{ echo: -0.5 }` leaves half of the echo.
   */
  effects?: Partial<Record<Effect, number>>;
  /** -1 dull to 1 thin. On a desk the ends of it are pads: under water, an old radio. */
  tone?: number;
  /** The filter of a desk itself, as a hand would set it, -1 to 1. */
  filter?: number;
  rate?: number;
  /** Pitch goes with the speed, as on a record. */
  vinyl?: boolean;
  /** Pads of a desk, 0 to 1; 0 takes one off. */
  pads?: Partial<Record<Pad, number>>;
  /** Moved up or down by so many semitones, from where it is. */
  semitones?: number;
  /** The bass of the recording: -1 takes it out, above 0 lifts it; its middle and its treble. */
  low?: number;
  mid?: number;
  high?: number;
  /** How loud, from where it is: -1 to 1. */
  level?: number;
  /** The same for the drums, in a record or beside it; above 0 they come in where there are none. */
  drums?: number;
  /** What moves by itself, 0 to 1: an unsteady tape, notches that wander through the sound, from side to side. */
  wow?: number;
  swirl?: number;
  sway?: number;
  /** How far the music steps back at every kick of the drums beside it: sidechain, or pumping. */
  pump?: number;
  /** Put the piece back as it was, before anything else here. */
  reset?: boolean;
  /** So much and no more, however much of it there is: "a little echo", "echo 30 %". */
  exact?: true;
};

/**
 * What a word does to the ones after it: "no drums", "less echo", "a little
 * echo", "very dirty". "down" is less of what can be turned down, and says
 * nothing of a speed: "turn the echo down", "slow it down". Where nothing
 * follows, it is about what came before: "drums off", "distort it a little".
 * "yes" ends a "no"; "skip" says nothing about sound, and "off" only where it
 * comes last: "Schlagzeug aus", but "aus dem Meer".
 */
export type TouchGrade = "no" | "less" | "down" | "yes" | "little" | "lots" | "skip" | "off";
export type TouchWords = Record<string, Touch | TouchGrade>;

/** Three semitones down or up, as on a record. */
const SLOWED = Math.pow(2, -3 / 12);
const SPED = Math.pow(2, 3 / 12);

/** English. An app adds its own words, or another language. */
export const TOUCHES: Record<string, Touch> = {
  ...Object.fromEntries(
    Object.keys(GROOVES).map((g) => [g === "jazz" ? "jazz drums" : g, { beat: g }]),
  ),
  // jazz itself is music to be found
  "jazz beat": { beat: "jazz" },
  "swing drums": { beat: "jazz" },
  "swing beat": { beat: "jazz" },
  brushes: { beat: "jazz" },
  dnb: { beat: "drum and bass" },
  "drum n bass": { beat: "drum and bass" },
  "drum & bass": { beat: "drum and bass" },
  "drum'n'bass": { beat: "drum and bass" },
  breaks: { beat: "breakbeat" },
  "hip-hop": { beat: "hip hop" },
  hiphop: { beat: "hip hop" },
  "boom bap": { beat: "hip hop" },
  "trip-hop": { beat: "trip hop" },
  triphop: { beat: "trip hop" },
  reggae: { beat: "dub" },
  lofi: { beat: "hip hop", tone: -0.25, effects: { drive: 0.2 } },
  "lo-fi": { beat: "hip hop", tone: -0.25, effects: { drive: 0.2 } },
  pulse: { beat: "heartbeat" },
  beat: { beat: true },
  beats: { beat: true },
  // a beat that is dropped comes in
  "drop the beat": { beat: true },
  "drop a beat": { beat: true },
  "drop the bass": { bass: true },
  drum: { beat: true },
  drums: { beat: true },
  percussion: { beat: true },
  rhythm: { beat: true },
  groove: { beat: true },
  groovy: { beat: true },
  bass: { bass: true },
  sub: { bass: true },
  distort: { effects: { drive: 0.6 } },
  // on a mixer; "a night drive" is something else
  "more drive": { effects: { drive: 0.6 } },
  "add drive": { effects: { drive: 0.6 } },
  "some drive": { effects: { drive: 0.4 } },
  overdrive: { effects: { drive: 0.7 } },
  distorted: { effects: { drive: 0.6 } },
  distortion: { effects: { drive: 0.6 } },
  dirty: { effects: { drive: 0.6 } },
  crunchy: { effects: { drive: 0.6 } },
  fuzz: { effects: { drive: 0.8 } },
  noisy: { effects: { drive: 0.8 } },
  echo: { effects: { echo: 0.6 } },
  echoes: { effects: { echo: 0.6 } },
  delay: { effects: { echo: 0.6 } },
  reverb: { effects: { space: 0.6 } },
  space: { effects: { space: 0.6 } },
  spacious: { effects: { space: 0.6 } },
  huge: { effects: { space: 0.8 } },
  cathedral: { effects: { space: 0.8 } },
  church: { effects: { space: 0.8 } },
  underwater: { tone: -0.7, effects: { space: 0.4 } },
  "under water": { tone: -0.7, effects: { space: 0.4 } },
  muffled: { tone: -0.6 },
  dull: { tone: -0.4 },
  darker: { tone: -0.35 },
  warmer: { tone: -0.2 },
  brighter: { tone: 0.25 },
  thin: { tone: 0.5 },
  thinner: { tone: 0.5 },
  radio: { tone: 0.5, effects: { drive: 0.35 } },
  telephone: { tone: 0.5, effects: { drive: 0.35 } },
  "less bass": { low: -0.6 },
  "less low notes": { low: -0.6 },
  "fewer low notes": { low: -0.6 },
  "more low notes": { low: 0.6 },
  "no bass": { bass: false, low: -1 },
  "without bass": { bass: false, low: -1 },
  "without the bass": { bass: false, low: -1 },
  "more bass": { low: 0.6 },
  "bass line": { bass: true },
  chopped: { pads: { chop: 0.6 } },
  chop: { pads: { chop: 0.6 } },
  choppy: { pads: { chop: 0.6 } },
  "chop up": { pads: { chop: 0.6 } },
  "cut up": { pads: { chop: 0.6 } },
  "cut it up": { pads: { chop: 0.6 } },
  stutter: { pads: { stutter: 0.6 } },
  stuttering: { pads: { stutter: 0.6 } },
  higher: { semitones: 1 },
  lower: { semitones: -1 },
  "too dark": { tone: 0.25 },
  "too bright": { tone: -0.3 },
  "too loud": { level: -0.3 },
  "too quiet": { level: 0.3 },
  "too fast": { rate: SLOWED, vinyl: true },
  "too slow": { rate: SPED, vinyl: true },
  "too much bass": { low: -0.6 },
  louder: { level: 0.3 },
  quieter: { level: -0.3 },
  softer: { level: -0.3, tone: -0.15 },
  slowed: { rate: SLOWED, vinyl: true },
  slower: { rate: SLOWED, vinyl: true },
  "slow it down": { rate: SLOWED, vinyl: true },
  "slow down": { rate: SLOWED, vinyl: true },
  "sped up": { rate: SPED, vinyl: true },
  "speed it up": { rate: SPED, vinyl: true },
  "speed up": { rate: SPED, vinyl: true },
  faster: { rate: SPED, vinyl: true },
  clean: { reset: true },
  original: { reset: true },
  reset: { reset: true },
  undo: { reset: true },
};

const small = (s: string) => new Set(s.split(" "));
const SKIP = small(
  "a an the and with to of in on at it it's this that song piece music track put make turn into some please like give me want i " +
    "would let lets let's have has under over behind be sound sounds bit also then its is effect effects take",
);
export const NO = small("no not don't dont without remove stop off out away drop kill mute");
const LESS = small("less fewer reduce");
/** With one of these "a little" is a little more than there is. */
const MORE = /(?<!\p{L})(?:more|mehr|noch|plus|encore|davantage|mas|mais)(?!\p{L})/u;
/** "With echo and louder" are two things, "the echo is too loud" is one. */
const AND = /(?<!\p{L})(?:and|with|und|mit|et|avec|y|con|e|com)(?!\p{L})/u;
const YES = small("but with add more plus");
const LITTLE = small("little slightly subtle gently touch");
const LOTS = small("very lots lot heavy heavily really extremely much massive");

const lists = new WeakMap<TouchWords, Map<string, Touch | TouchGrade>>();
/** The words of a table as they are compared. */
export function listOf(words: TouchWords): Map<string, Touch | TouchGrade> {
  let l = lists.get(words);
  if (!l) lists.set(words, (l = new Map(Object.entries(words).map(([k, v]) => [folded(k), v]))));
  return l;
}

export type ReadTouch = { touch: Touch; unknown: string[] };

export function readTouch(text: string, words: TouchWords = TOUCHES): ReadTouch {
  const { touch, unknown } = hearTouch(text, words);
  return { touch, unknown };
}

/** The same, with the sounds in the words they were said in, and what was left between them: null where a sound (or a saying) was, "," where a thought ended. */
export function hearTouch(
  text: string,
  words: TouchWords = TOUCHES,
  /** `apart`: the drums are played beside a record, and "louder drums" are louder than it. */
  o: { apart?: boolean } = {},
): ReadTouch & { left: (string | null)[]; heard: string[] } {
  const touch: Touch = {};
  const unknown: string[] = [];
  const left: (string | null)[] = [];
  const heard: string[] = [];
  let s = text.toLowerCase().normalize("NFC").replace(/[’`´]/g, "'");
  const tempo = /\b(\d{2,3})\s*(bpm|beats (a|per) minute)\b/.exec(s);
  if (tempo) {
    touch.bpm = Math.min(220, Math.max(40, Number(tempo[1])));
    s = s.replace(tempo[0], " , ");
  }
  // "10% faster": as far as that, and no further
  const share =
    /(?:\bby )?(?<!\d)(100|\d{1,2}) ?(?:%|percent|per cent|prozent|pour ?cent|por ciento|por cento)/.exec(
      s,
    );
  if (share) s = s.replace(share[0], " ");
  const list = listOf(words);
  // "house-beat" is two words here, unless the list has it as one ("trip-hop")
  const w = (s.match(/[\p{L}\p{M}\p{N}'&-]+|[,.;:!?]/gu) ?? []).flatMap((x) =>
    x.includes("-") && !list.has(folded(x)) ? x.split("-").filter(Boolean) : [x],
  );
  const key = w.map(folded);

  // first what each word means, "?" being one that is not known
  const said: Meaning[] = [];
  for (let i = 0; i < key.length; i++) {
    const one = key[i] as string;
    if (/^[,.;:!?]$/.test(one)) {
      said.push(",");
      left.push(",");
      continue;
    }
    let means: Touch | TouchGrade | undefined;
    let long = 1;
    for (const n of [4, 3, 2, 1]) {
      means = i + n <= key.length ? list.get(key.slice(i, i + n).join(" ")) : undefined;
      if (means) {
        long = n;
        break;
      }
    }
    // "un peu d'écho", "l'écho": the word is what follows the apostrophe
    if (!means && one.includes("'")) means = list.get(one.slice(one.indexOf("'") + 1));
    means ??= YES.has(one)
      ? "yes"
      : NO.has(one)
        ? "no"
        : LESS.has(one)
          ? "less"
          : LITTLE.has(one)
            ? "little"
            : LOTS.has(one)
              ? "lots"
              : SKIP.has(one)
                ? "skip"
                : undefined;
    if (o.apart && isBass(means) && THE.has(key[i - 1] as string) && key[i - 2] !== "de")
      means = THE_BASS;
    if (!means) unknown.push(w[i] as string);
    else if (typeof means === "object") heard.push(w.slice(i, i + long).join(" "));
    said.push(means ?? "?");
    // nobody is ill in "sick of the drums", or crazy in "the echo drives me crazy"
    const spent = typeof means === "object" || long > 1;
    for (const x of key.slice(i, i + long)) left.push(spent ? null : x);
    i += long - 1;
  }

  // then what belongs to what, one thought after the other
  const done: Meant[] = [];
  for (let at = 0; at < said.length;) {
    const stop = said.indexOf(",", at);
    const thought = said.slice(at, stop < 0 ? said.length : stop);
    at += thought.length + 1;
    const before = done.length;
    let no = false;
    let less = false;
    let much = 1;
    const loud = o.apart ? thought.find(isLoudness) : undefined;
    const theirs = loud && thought.some((x, i) => isDrums(x) && thought[i - 1] !== "yes");
    // "the echo is too loud"
    const its = loud && !theirs && !AND.test(folded(s)) && thought.filter(isObject).length === 2;
    if (its) less = (loud.level as number) < 0 && thought.some(isEffect);
    const deep = o.apart && thought.some((x) => isBass(x) || x === THE_BASS);
    thought.forEach((as, i) => {
      if (theirs && isDrums(as)) return;
      // a lower bass is more of it, and not all of the music a note lower
      if (deep && isPitch(as)) return;
      if (its && as === loud && thought.some((x) => isEffect(x) || isBass(x) || x === THE_BASS))
        return;
      const x =
        as === "off"
          ? i === thought.length - 1
            ? "no"
            : "skip"
          : theirs && as === loud
            ? OF_THE_DRUMS(loud)
            : its && (isBass(as) || as === THE_BASS)
              ? OF_THE_BASS(loud)
              : as;
      if (typeof x === "object") {
        done.push({ touch: x, no, less, much });
        much = 1;
        return;
      }
      // "without drums, but with echo"; "don't add a beat" and "no more echo" still want none
      if (x === "yes" && thought[i - 1] !== "no") no = less = false;
      if (x === "yes" || x === "skip" || x === "?" || x === ",") return;
      const rest = thought.slice(i + 1);
      const next = rest.indexOf("yes", 1);
      const about = (x === "no" || x === "less") && next >= 0 ? rest.slice(0, next) : rest;
      const last = done[done.length - 1];
      const ahead = about.some((y) => typeof y === "object" || y === "?");
      if (x === "no") {
        if (ahead) no = true;
        else if (last && done.length > before) last.no = true;
      } else if (x === "less" || x === "down") {
        const turned = (y: Meaning) => typeof y === "object" && (x === "less" || canBeTurned(y));
        if (about.some(turned)) less = true;
        else if (!ahead && last && done.length > before && turned(last.touch)) last.less = true;
      } else {
        const by = x === "little" ? 0.5 : 1.6;
        if (ahead) much = by;
        else if (last) last.much = by;
      }
    });
  }
  for (const d of done) add(touch, d);
  const little = (d: Meant) => d.much < 1 && !d.no && !d.less && isEffect(d.touch);
  if (done.some(little) && !MORE.test(folded(text))) touch.exact = true;
  const by = share && Number(share[1]) / 100;
  if (by && touch.rate) touch.rate = 1 + Math.sign(touch.rate - 1) * by;
  else if (by && allTo(touch, by)) touch.exact = true;
  return { touch, unknown, left, heard };
}

/** Every effect, pad and motion there is something of, as so much. False where there is none. */
function allTo(t: Touch, v: number): boolean {
  let any = false;
  const all = [
    [t.effects, EFFECTS],
    [t.pads, PADS],
    [t, [...MOVING, "pump"]],
  ] as unknown as [Record<string, number> | undefined, string[]][];
  for (const [of, names] of all)
    for (const k of names)
      if (of && (of[k] ?? 0) > 0) {
        of[k] = v;
        any = true;
      }
  return any;
}

type Meaning = Touch | TouchGrade | "," | "?";
/** Something about the sound, and how it is wanted: not at all, less of it, a little or a lot. */
type Meant = { touch: Touch; no: boolean; less: boolean; much: number };
/** "Drums", and no more than that. */
const isDrums = (x: Meaning | undefined): boolean =>
  typeof x === "object" && x.beat === true && Object.keys(x).length === 1;
/** "Bass", and no more than that. */
const isBass = (x: Meaning | undefined): boolean =>
  typeof x === "object" && x.bass === true && Object.keys(x).length === 1;
/** "Make the bass deeper": that of the record, and not a line played under it. */
const THE_BASS: Touch = { low: 0.6 };
const THE = small("the der den die la le les el los o os this that diesen ce cette ese esse");
/** "Lower", "a note higher". */
const isPitch = (x: Meaning): boolean =>
  typeof x === "object" && x.semitones !== undefined && Object.keys(x).length === 1;
/** "Louder", "too loud". */
const isLoudness = (x: Meaning): x is Touch => typeof x === "object" && x.level !== undefined;
const OF_THE_DRUMS = ({ level }: Touch): Touch => ({ drums: level });
/** "The bass is too loud" is less bass. */
const OF_THE_BASS = ({ level }: Touch): Touch => ({ low: 2 * (level as number) });
const isObject = (x: Meaning): x is Touch => typeof x === "object";
/** An echo, a room, dirt, or something that moves by itself. */
const isEffect = (x: Meaning) =>
  isObject(x) &&
  !x.rate &&
  !x.beat &&
  !!(x.effects ?? x.pads ?? x.wow ?? x.swirl ?? x.sway ?? x.pump);
/** What has a knob that could be turned down. */
const canBeTurned = (x: Touch) =>
  isEffect(x) || isDrums(x) || !!(x.bass ?? x.low ?? x.mid ?? x.high ?? x.level ?? x.drums);

function add(to: Touch, { touch: t, no: none, less, much }: Meant) {
  const most = (v: number) => Math.max(-1, Math.min(1, v * much));
  // "less echo" is not none; less of a speed or of a shade is none
  const share = -Math.min(0.9, 0.5 * much);
  const some = (v: number) => (none ? 0 : less ? share : most(v));
  const no = none || less;
  if (less && !none) {
    if (t.beat === true) return void (to.drums = -most(0.3));
    if (t.bass) return void (to.low = -most(0.6));
  }
  // without the bass is also without the line that is played under it
  if (t === THE_BASS && none) to.bass = false;
  if (t.beat !== undefined) {
    if (no) to.beat = false;
    // a named groove is not undone by the plain word after it: "drum and bass beats"
    else if (typeof t.beat === "string" || typeof to.beat !== "string") to.beat = t.beat;
  }
  if (t.bass !== undefined) {
    to.bass = t.bass && !no;
    // without the bass is also without that of the recording
    if (t.bass && no) to.low = -1;
  }
  for (const e of EFFECTS) {
    const v = t.effects?.[e];
    if (v !== undefined) to.effects = { ...to.effects, [e]: some(v) };
  }
  if (t.tone !== undefined) to.tone = no ? 0 : most(t.tone);
  for (const k of ["wow", "swirl", "sway", "pump"] as const) {
    const v = t[k];
    if (v !== undefined) to[k] = some(v);
  }
  if (t.rate !== undefined) to.rate = no ? 1 : 1 + (t.rate - 1) * much;
  if (t.vinyl !== undefined) to.vinyl = !no;
  for (const p of PADS) {
    const v = t.pads?.[p];
    if (v !== undefined) to.pads = { ...to.pads, [p]: some(v) };
  }
  if (t.semitones !== undefined && !no)
    to.semitones = (to.semitones ?? 0) + t.semitones * (much > 1 ? 2 : 1);
  for (const k of ["low", "mid", "high"] as const) {
    const v = t[k];
    if (v !== undefined) to[k] = none ? -1 : less ? -Math.sign(v) * most(0.6) : most(v);
  }
  if (t.level !== undefined && !none) to.level = less ? -most(t.level) : most(t.level);
  if (t.drums !== undefined && !none) to.drums = less ? -most(t.drums) : most(t.drums);
  if (t.reset && !no) to.reset = true;
}

/** One touch on top of another: what the upper one says counts. */
export const laid = (under: Touch, over: Touch): Touch => ({
  ...under,
  ...over,
  ...(under.effects || over.effects ? { effects: { ...under.effects, ...over.effects } } : {}),
  ...(under.pads || over.pads ? { pads: { ...under.pads, ...over.pads } } : {}),
});

/** A manner of making music, laid on what plays: its drums, its bass and its sound. What is played by hand has none of them. */
export function touchOf(style: string): Touch | null {
  const s = Object.hasOwn(STYLES, style) ? STYLES[style] : undefined;
  if (!s || s.form === "played") return null;
  const { drive = 0, echo = 0, space = 0, tone = 0, wow = 0 } = s.original;
  return {
    beat: s.grooves[0] ?? false,
    bass: !!s.bass && !!s.grooves.length,
    tone,
    effects: { drive, echo: Math.max(echo, s.master.echo * 0.4), space },
    ...(wow > 0.2 ? { wow } : {}),
    ...(s.chop > 0.9 ? { pads: { stutter: 0.4 } } : {}),
  };
}

export const isEmptyTouch = (t: Touch): boolean => Object.keys(t).length === 0;

/** Bring the bass to the key a deck sounds in now, its speed counted. */
export function tuneBeat(beat: Beat, d: DeckState): void {
  const shift = d.vinyl ? 12 * Math.log2(d.rate) : 0;
  beat.setKey(d.track?.key ?? d.track?.sound?.keyIn ?? null, shift);
}

/** Carry it out on a deck and its drums. */
export function applyTouch(t: Touch, on: { mixer: Mixer; deck: 0 | 1; beat: Beat }): void {
  const { mixer, deck, beat } = on;
  const piece: Track | null = mixer.deck(deck).track;
  if (t.reset) {
    for (const e of EFFECTS) mixer.setEffect(deck, e, 0);
    mixer.setTone(deck, 0);
    mixer.setVinyl(deck, false);
    mixer.setRate(deck, 1);
    if (t.beat === undefined) beat.stop();
  }
  if (t.vinyl !== undefined) mixer.setVinyl(deck, t.vinyl);
  if (t.rate !== undefined) mixer.setRate(deck, t.rate);
  if (t.tone !== undefined) mixer.setTone(deck, t.tone);
  for (const e of EFFECTS) {
    const v = t.effects?.[e];
    if (v !== undefined)
      mixer.setEffect(deck, e, v < 0 ? amount(v, mixer.deck(deck).effects[e]) : v);
  }
  if (t.bass !== undefined) beat.setBass(t.bass);
  const own = (piece?.sound?.bpm ?? 0) * mixer.deck(deck).rate || undefined;
  if (t.beat === false) return beat.stop();
  if (t.beat) {
    beat.setGroove(t.beat === true ? (beat.groove() ?? grooveFor(piece)) : t.beat, own);
  } else if (t.bass && !beat.groove()) beat.setGroove(grooveFor(piece), own);
  tuneBeat(beat, mixer.deck(deck));
  if (t.bpm !== undefined) beat.setBpm(t.bpm);
  if (t.beat || t.bass || (t.bpm !== undefined && beat.groove())) beat.start();
}

const NEARLY_HALF = 0.6;
const NEARLY_TWICE = 1.7;
/** Said so, it is half or twice the speed, and not a record that is held back a little. */
const isStep = (rate = 1, vinyl = false) => !vinyl && (rate <= NEARLY_HALF || rate >= NEARLY_TWICE);

/** What a touch means on a desk: the pads that do it. "Under water" is one pad there, not a filter and a room. */
function padsOf(t: Touch): Partial<Record<Pad, number>> {
  const out: Partial<Record<Pad, number>> = { ...t.pads };
  const e = t.effects ?? {};
  const tone = t.tone ?? 0;
  if (tone <= -0.55) out.water = Math.min(1, (-tone - 0.45) / 0.4);
  else if (tone >= 0.45 && (e.drive ?? 0) > 0) out.radio = 0.6;
  if (e.echo !== undefined) out.echo = e.echo;
  if (e.space !== undefined && !out.water) out.room = e.space;
  if (e.drive !== undefined && !out.radio) out.distort = e.drive;
  if (t.rate === 1) out.slow = 0;
  return out;
}

const round = (v: number) => Math.round(v * 1000) / 1000;
/** From `was` a step on, as wide as `v` is beside what is usual: never past the end. */
const stepOn = (was: number, v: number, usual: number) =>
  round(was + Math.sign(v) * (1 - Math.abs(was)) * 0.45 * Math.min(1.6, Math.abs(v) / usual));
/** An effect, a pad or a motion: below 0 a share of it goes; more than nothing is at least a step more than there was. */
function amount(v: number, was: number, exact = false): number {
  if (v < 0) return was * (1 + v) < 0.08 ? 0 : round(was * (1 + v));
  return !v || !was || exact ? v : Math.max(v, stepOn(was, v, 0.6));
}
/** Nothing, but somebody was on the way up or down: "more" goes on from there. */
const NOWHERE = 0.001;
const flat = (v: number) => (Math.abs(v) <= NOWHERE ? 0 : v);
/** The filter and the three bands go both ways: "darker" after "brighter" is about as it was. */
function shade(v: number, was: number): number {
  if (!v || !was || Math.abs(v) >= 0.95) return v;
  if (Math.sign(v) === Math.sign(was)) return stepOn(was, v, 0.5);
  return Math.abs(was + v) < 0.12 ? Math.sign(v) * NOWHERE : round(was + v);
}
const KNOB = { wow: "wobble", swirl: "swirl", sway: "sway" } as const;
const MOVING = ["wow", "swirl", "sway"] as const;
const BANDS = ["low", "mid", "high"] as const;

/**
 * What a sentence comes to on a deck as it is now: "darker" said twice is
 * darker still, "less echo" is half of it, "less bass" after "more bass" is
 * about as it was, and "a little echo" is a little, however much there was.
 * Give the answer to `applyTouchToDeck` and keep it for `further`.
 */
export function settled(
  t: Touch,
  { desk, deck, beat }: { desk: Desk; deck: 0 | 1; beat?: Beat },
): Touch {
  const { effects, pads, tone, exact, ...rest } = t;
  const out: Touch = rest;
  const on = desk.pads.on(deck);
  const at = (c: string) => desk.value(`${deck ? "b" : "a"}.${c}` as Control);
  const all = padsOf({ pads, effects, tone });
  const shaded = all.water || all.radio ? undefined : tone;
  for (const p of PADS) if (all[p] !== undefined) all[p] = amount(all[p], on[p], exact);
  // under water the filter is hardly heard: brighter is nearer to the surface
  if (shaded && on.water) all.water = amount(shaded > 0 ? -0.5 : -shaded, on.water);
  else if (shaded) out.filter = shade(shaded, at("filter"));
  else if (shaded === 0) out.tone = 0;
  if (Object.keys(all).length) out.pads = all;
  for (const k of MOVING) if (out[k] !== undefined) out[k] = amount(out[k], at(KNOB[k]), exact);
  for (const k of BANDS) if (out[k] !== undefined) out[k] = shade(out[k], at(k));
  if (out.pump !== undefined) out.pump = amount(out.pump, beat?.pump() ?? 0, exact);
  return out;
}

/**
 * "Slower" and "faster" said of a record nobody mixes with: a hand holds it back or lets go of it, and once more is
 * further. How much it holds then, and how fast the record itself runs; `was` is that before.
 */
function paced(rate: number, held: number, was: number): { slow: number; rate: number } {
  // one that had been made faster is that much less so first
  const own = was > 1.1 ? 1 : was;
  const all = (was / own) * slowedTo(held) * rate;
  // it goes on where a hand can hold it back no further
  if (all < 0.95) return { slow: heldFor(all), rate: own * Math.min(1, all / slowedTo(1)) };
  return { slow: 0, rate: Math.abs(all - 1) < 0.01 ? own : own * all };
}

/**
 * Carry it out on a deck of a desk, and on the drums beside it. `piece` is what
 * lies on the deck, and `drums` says that it has drums of its own which this
 * page can play apart (split.ts): then "no drums" takes those out, and another
 * beat takes their place. Everything it does can be undone by hand, or by
 * "reset". True where two records walk in step and both have changed their
 * speed, so that they still do.
 */
export function applyTouchToDeck(
  t: Touch,
  on: {
    desk: Desk;
    decks: readonly [Deck, Deck];
    deck: 0 | 1;
    beat: Beat;
    piece: Track | null;
    drums?: boolean;
  },
): boolean {
  const { desk, deck, beat, piece } = on;
  const d = on.decks[deck];
  const other = on.decks[deck ? 0 : 1];
  const name = deck ? "b" : "a";
  const inStep =
    d.state().playing && other.state().playing && (d.state().synced || other.state().synced);
  // the one that follows gets its speed from the other
  const lead = inStep && d.state().synced ? other : d;
  const was = lead.state().rate;
  if (t.reset) {
    desk.pads.clear(deck);
    for (const c of [
      ...(["low", "mid", "high", "filter", "echo", "space", "drive"] as const),
      ...MOTIONS,
    ])
      desk.set(`${name}.${c}`, 0);
    for (const c of ["level", "drums", "music"] as const) desk.set(`${name}.${c}`, 1);
    d.setTranspose(0);
    if (was !== 1 && lead === d && !inStep) d.setRate(1);
    if (t.beat === undefined) beat.stop();
    beat.setLevel(BEAT_LEVEL);
    beat.setPump(0);
  }
  if (t.pump !== undefined) beat.setPump(t.pump < 0 ? amount(t.pump, beat.pump()) : t.pump);
  const pads = padsOf(t);
  const held = desk.pads.on(deck).slow;
  let rate: number | undefined;
  if (t.rate && t.rate !== 1 && !isStep(t.rate, t.vinyl) && t.pads?.slow === undefined) {
    if (!inStep) ({ slow: pads.slow, rate } = paced(t.rate, held, was));
    else if (held && t.rate > 1) [pads.slow, rate] = [0, was];
  }
  const were = desk.pads.on(deck);
  for (const p of PADS) {
    const v = pads[p];
    if (v !== undefined) desk.pads.set(deck, p, v < 0 ? amount(v, were[p]) : v);
  }
  // a shade darker or brighter is the filter; further than that is a pad
  const shaded = t.filter ?? (pads.water || pads.radio ? undefined : t.tone);
  if (shaded !== undefined) desk.set(`${name}.filter`, flat(shaded));
  if (t.tone === 0) desk.pads.set(deck, "water", 0);
  for (const k of BANDS) {
    const v = t[k];
    if (v !== undefined) desk.set(`${name}.${k}`, flat(v));
  }
  for (const k of MOVING) {
    const [v, c] = [t[k], `${name}.${KNOB[k]}` as const];
    if (v !== undefined) desk.set(c, v < 0 ? amount(v, desk.value(c)) : v);
  }
  if (t.level !== undefined) desk.set(`${name}.level`, desk.value(`${name}.level`) + t.level);
  if (t.semitones) d.setTranspose(d.state().transpose + t.semitones);

  const steady = (d.grid()?.steady ?? 0) >= 0.6;
  const own = d.state().bpm;
  // "half speed" is half of its own, however it was bent before
  if (t.rate !== undefined && rate === undefined)
    rate = t.rate === 1 ? 1 : (isStep(t.rate, t.vinyl) && !isStep(was) ? 1 : was) * t.rate;
  if (rate !== undefined) {
    if (rate !== was) lead.setRate(rate);
  } else if (t.bpm !== undefined && steady && own) {
    // "128 bpm" said of a record that has a beat is its speed; 64 will do as well
    const by = [0.5, 1, 2].map((k) => ((t.bpm as number) * k) / own);
    lead.setRate(
      was * by.reduce((a, b) => (Math.abs(Math.log2(b)) < Math.abs(Math.log2(a)) ? b : a)),
    );
  }
  const both = inStep && lead.state().rate !== was;

  // the bass that comes back is the recording's; a line played under it comes back only with drums that are on
  const back = t.bass === true && t.low === 0;
  if (t.bass !== undefined && (!back || beat.groove())) beat.setBass(t.bass);
  const s = d.state();
  if (t.beat === false) {
    beat.stop();
    if (on.drums) desk.set(`${name}.drums`, 0);
    return both;
  }
  let inside = false; // it is about the drums in the recording, and those are there
  if (on.drums) {
    const own = desk.apart(deck);
    if (own.drums < 1 && (t.beat === true || (!own.drums && (t.drums ?? 0) > 0))) {
      // "the drums back", and "louder drums" where they are out
      desk.set(`${name}.drums`, 1);
      inside = true;
    } else if (typeof t.beat === "string") desk.set(`${name}.drums`, 0);
    else if (t.drums && own.drums) {
      // one of the two stays as loud as it is, the other steps back
      const by = Math.min(20, own.drums / Math.max(0.05, own.music)) * 8 ** t.drums;
      desk.set(`${name}.drums`, Math.min(1, by));
      desk.set(`${name}.music`, Math.min(1, 1 / by));
      inside = true;
    }
  }
  // "louder drums" is half as loud again; where there are none yet it is drums, and what pumps needs some as well
  const wanted = ((t.drums ?? 0) > 0 && !inside) || (t.pump ?? 0) > 0;
  const drums = inside ? undefined : (t.beat ?? (wanted && !beat.playing() ? true : undefined));
  if (t.drums && beat.playing())
    beat.setLevel(Math.min(1, Math.max(0.05, beat.level() * 4 ** t.drums)));
  if (drums)
    beat.setGroove(
      drums === true ? (beat.groove() ?? grooveFor(piece)) : drums,
      steady ? s.bpm : undefined,
    );
  else if (t.bass && !back && !beat.groove())
    beat.setGroove(grooveFor(piece), steady ? s.bpm : undefined);
  beat.setKey(piece?.key ?? piece?.sound?.keyIn ?? null, s.transpose);
  if (t.bpm !== undefined) beat.setBpm(t.bpm);
  if (drums || (t.bass && !back) || (t.bpm !== undefined && beat.groove())) beat.start();
  return both;
}
