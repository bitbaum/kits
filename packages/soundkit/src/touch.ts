/**
 * Changing a piece by saying so: "add drum and bass beats", "slowed, with
 * echo", "distort it a little", "no beat".
 *
 * Like `readWish`, a plain word list: at once, offline, and honest about the
 * words it did not know. A language model fills the same `Touch`, and
 * `applyTouch` carries it out either way.
 */
import type { Track } from "./catalogue.js";
import { GROOVES, grooveFor, type Beat } from "./beat.js";
import type { Deck } from "./deck.js";
import type { Desk } from "./desk.js";
import { EFFECTS, type DeckState, type Effect, type Mixer } from "./mixer.js";
import { PADS, type Pad } from "./pads.js";

export type Touch = {
  /** A groove's name; true = whichever fits; false = no beat. */
  beat?: string | boolean;
  bpm?: number;
  bass?: boolean;
  effects?: Partial<Record<Effect, number>>;
  /** -1 dull to 1 thin. */
  tone?: number;
  rate?: number;
  /** Pitch goes with the speed, as on a record. */
  vinyl?: boolean;
  /** Pads of a desk, 0 to 1; 0 takes one off. */
  pads?: Partial<Record<Pad, number>>;
  /** Moved up or down by so many semitones, from where it is. */
  semitones?: number;
  /** The bass of the recording: -1 takes it out, above 0 lifts it. */
  low?: number;
  /** How loud, from where it is: -1 to 1. */
  level?: number;
  /** Put the piece back as it was, before anything else here. */
  reset?: boolean;
};

/** What a word does to the ones after it: "no drums", "a little echo", "very dirty". "yes" ends a "no". */
export type TouchGrade = "no" | "yes" | "little" | "lots";
export type TouchWords = Record<string, Touch | TouchGrade>;

/** Three semitones down or up, as on a record. */
const SLOWED = Math.pow(2, -3 / 12);
const SPED = Math.pow(2, 3 / 12);

/** English. An app adds its own words, or another language. */
export const TOUCHES: Record<string, Touch> = {
  ...Object.fromEntries(Object.keys(GROOVES).map((g) => [g, { beat: g }])),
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
  drum: { beat: true },
  drums: { beat: true },
  percussion: { beat: true },
  rhythm: { beat: true },
  bass: { bass: true },
  sub: { bass: true },
  distort: { effects: { drive: 0.6 } },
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
  "no bass": { bass: false, low: -1 },
  "without bass": { bass: false, low: -1 },
  "without the bass": { bass: false, low: -1 },
  "more bass": { low: 0.6 },
  "bass line": { bass: true },
  chopped: { pads: { chop: 0.6 } },
  chop: { pads: { chop: 0.6 } },
  choppy: { pads: { chop: 0.6 } },
  stutter: { pads: { stutter: 0.6 } },
  stuttering: { pads: { stutter: 0.6 } },
  higher: { semitones: 1 },
  lower: { semitones: -1 },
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

const SKIP = new Set(
  (
    "a an the and with to of in on at it this that song piece music track put add make turn into some please like more give me want " +
    "i would let lets let's have has under over behind be sound sounds bit but also then under its is effect effects"
  ).split(" "),
);
const NO = new Set(["no", "without", "remove", "stop", "less", "off", "drop", "kill"]);
const LITTLE = new Set(["little", "slightly", "subtle", "gently", "touch"]);
const LOTS = new Set([
  "very",
  "lots",
  "lot",
  "heavy",
  "heavily",
  "really",
  "extremely",
  "much",
  "massive",
]);

export type ReadTouch = { touch: Touch; unknown: string[] };

export function readTouch(text: string, words: TouchWords = TOUCHES): ReadTouch {
  const touch: Touch = {};
  const unknown: string[] = [];
  let s = text.toLowerCase().normalize("NFC").replace(/[’`]/g, "'");
  const tempo = /\b(\d{2,3})\s*(bpm|beats (a|per) minute)\b/.exec(s);
  if (tempo) {
    touch.bpm = Math.min(220, Math.max(40, Number(tempo[1])));
    s = s.replace(tempo[0], " , ");
  }
  const list = Object.fromEntries(
    Object.entries(words).map(([k, v]) => [k.toLowerCase().normalize("NFC"), v]),
  );
  // "house-beat" is two words here, unless the list has it as one ("trip-hop")
  const w = (s.match(/[\p{L}\p{M}\p{N}'&-]+|,/gu) ?? []).flatMap((x) =>
    x.includes("-") && !Object.hasOwn(list, x) ? x.split("-").filter(Boolean) : [x],
  );
  let no = false;
  let much = 1;
  for (let i = 0; i < w.length; i++) {
    const one = w[i] as string;
    let hit = "";
    for (const n of [4, 3, 2, 1]) {
      const phrase = w.slice(i, i + n).join(" ");
      if (i + n <= w.length && Object.hasOwn(list, phrase)) {
        hit = phrase;
        i += n - 1;
        break;
      }
    }
    // "un peu d'écho", "l'écho": the word is what follows the apostrophe
    const tail = one.slice(one.indexOf("'") + 1);
    if (!hit && tail !== one && Object.hasOwn(list, tail)) hit = tail;
    const means = hit ? (list[hit] as Touch | TouchGrade) : null;
    if (means === "no" || means === "yes") no = means === "no";
    else if (means === "little" || means === "lots") much = means === "little" ? 0.5 : 1.6;
    else if (means) {
      add(touch, means, no, much);
      much = 1;
    } else if (one === "," || one === "but" || one === "with" || one === "add") no = false;
    else if (NO.has(one)) no = true;
    else if (LITTLE.has(one)) much = 0.5;
    else if (LOTS.has(one)) much = 1.6;
    else if (!SKIP.has(one)) unknown.push(one);
  }
  // "distort it a little", "echo, lots": said after what it is about
  if (much !== 1 && touch.effects && Object.keys(touch.effects).length === 1)
    for (const e of EFFECTS)
      if (touch.effects[e]) touch.effects[e] = Math.min(1, touch.effects[e] * much);
  return { touch, unknown };
}

function add(to: Touch, t: Touch, no: boolean, much: number) {
  if (t.beat !== undefined) {
    if (no) to.beat = false;
    // a named groove is not undone by the plain word after it: "drum and bass beats"
    else if (typeof t.beat === "string" || typeof to.beat !== "string") to.beat = t.beat;
  }
  if (t.bass !== undefined) to.bass = t.bass && !no;
  for (const e of EFFECTS) {
    const v = t.effects?.[e];
    if (v !== undefined) to.effects = { ...to.effects, [e]: no ? 0 : Math.min(1, v * much) };
  }
  if (t.tone !== undefined) to.tone = no ? 0 : Math.max(-1, Math.min(1, t.tone * much));
  if (t.rate !== undefined) to.rate = no ? 1 : 1 + (t.rate - 1) * much;
  if (t.vinyl !== undefined) to.vinyl = !no;
  for (const p of PADS) {
    const v = t.pads?.[p];
    if (v !== undefined) to.pads = { ...to.pads, [p]: no ? 0 : Math.min(1, v * much) };
  }
  if (t.semitones !== undefined && !no)
    to.semitones = (to.semitones ?? 0) + t.semitones * (much > 1 ? 2 : 1);
  if (t.low !== undefined) to.low = no ? -1 : t.low;
  if (t.level !== undefined && !no) to.level = Math.max(-1, Math.min(1, t.level * much));
  if (t.reset && !no) to.reset = true;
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
    if (v !== undefined) mixer.setEffect(deck, e, v);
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

/** What a touch means on a desk: the pads that do it. "Under water" is one pad there, not a filter and a room. */
function padsOf(t: Touch): Partial<Record<Pad, number>> {
  const out: Partial<Record<Pad, number>> = { ...t.pads };
  const e = t.effects ?? {};
  const tone = t.tone ?? 0;
  if (tone <= -0.55) out.water = Math.min(1, (-tone - 0.45) / 0.4);
  else if (tone >= 0.45 && e.drive) out.radio = 0.6;
  if (e.echo !== undefined) out.echo = e.echo;
  if (e.space !== undefined && !out.water) out.room = e.space;
  if (e.drive !== undefined && !out.radio) out.distort = e.drive;
  if (t.rate !== undefined && t.rate < 1)
    out.slow = Math.min(1, Math.max(0.05, (0.9 - t.rate) / 0.2));
  if (t.rate === 1) out.slow = 0;
  return out;
}

/**
 * Carry it out on a deck of a desk, and on the drums beside it. `piece` is what
 * lies on the deck. Everything it does can be undone by hand, or by "reset".
 */
export function applyTouchToDeck(
  t: Touch,
  on: { desk: Desk; decks: readonly [Deck, Deck]; deck: 0 | 1; beat: Beat; piece: Track | null },
): void {
  const { desk, deck, beat, piece } = on;
  const d = on.decks[deck];
  const name = deck ? "b" : "a";
  if (t.reset) {
    desk.pads.clear(deck);
    for (const c of ["low", "mid", "high", "filter", "echo", "space", "drive"] as const)
      desk.set(`${name}.${c}`, 0);
    desk.set(`${name}.level`, 1);
    d.setTranspose(0);
    if (t.beat === undefined) beat.stop();
  }
  const pads = padsOf(t);
  for (const p of PADS) {
    const v = pads[p];
    if (v !== undefined) desk.pads.set(deck, p, v);
  }
  // a shade darker or brighter is the filter; further than that is a pad
  if (t.tone !== undefined && !pads.water && !pads.radio) desk.set(`${name}.filter`, t.tone);
  if (t.low !== undefined) desk.set(`${name}.low`, t.low);
  if (t.level !== undefined) desk.set(`${name}.level`, desk.value(`${name}.level`) + t.level);
  if (t.semitones) d.setTranspose(d.state().transpose + t.semitones);
  if (t.rate !== undefined && t.rate > 1) d.setRate(d.state().rate * t.rate);

  if (t.bass !== undefined) beat.setBass(t.bass);
  const s = d.state();
  const own = (d.grid()?.steady ?? 0) >= 0.6 ? s.bpm : undefined;
  if (t.beat === false) return beat.stop();
  if (t.beat) beat.setGroove(t.beat === true ? (beat.groove() ?? grooveFor(piece)) : t.beat, own);
  else if (t.bass && !beat.groove()) beat.setGroove(grooveFor(piece), own);
  beat.setKey(piece?.key ?? piece?.sound?.keyIn ?? null, s.transpose);
  if (t.bpm !== undefined) beat.setBpm(t.bpm);
  if (t.beat || t.bass || (t.bpm !== undefined && beat.groove())) beat.start();
}
