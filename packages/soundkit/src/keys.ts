/**
 * Musical keys, and how far apart two of them are.
 *
 * DJs call it harmonic mixing: two pieces blend when their keys share most of
 * their notes. The wheel of fifths is the whole theory. One step round it
 * changes one note of the scale, and a major key shares every note with its
 * relative minor. "Camelot" numbers are that wheel with the names filed off,
 * and DJs know them, so they are offered too.
 */
export type Key = { /** 0 = C, 1 = C sharp … 11 = B. */ tonic: number; minor: boolean };

/** The steps of the two scales from their first note. */
export const MAJOR = [0, 2, 4, 5, 7, 9, 11] as const;
export const MINOR = [0, 2, 3, 5, 7, 8, 10] as const;

const LETTER: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** "C# minor", "Eb major", "F♯ minor", "D flat major", "Am" and "G" are understood; anything else is null. */
export function parseKey(name: string): Key | null {
  // a number on the wheel, as programs for DJs write it: "8A" and "1m" are A minor, "8B" and "1d" C major
  const n = /^\s*(1[0-2]|0?[1-9])\s*([abdm])\s*$/i.exec(name);
  if (n) {
    const kind = (n[2] as string).toLowerCase();
    const minor = kind === "a" || kind === "m";
    const major = ((Number(n[1]) + (kind === "d" || kind === "m" ? 11 : 4)) * 7) % 12;
    return { tonic: minor ? (major + 9) % 12 : major, minor };
  }
  const m = /^\s*([A-G])[\s-]*(#|♯|sharp|b|♭|flat)?[\s-]*(major|minor|maj|min|m)?\s*$/i.exec(name);
  if (!m) return null;
  const letter = (m[1] as string).toUpperCase();
  const acc = (m[2] ?? "").toLowerCase();
  const shift = !acc ? 0 : /^(#|♯|sharp)$/.test(acc) ? 1 : -1;
  return {
    tonic: ((LETTER[letter] as number) + shift + 12) % 12,
    minor: /^m(in(or)?)?$/i.test(m[3] ?? ""),
  };
}

/** Place on the wheel of fifths, 0–11, a minor key standing with its relative major. */
function wheel(k: Key): number {
  const major = k.minor ? (k.tonic + 3) % 12 : k.tonic;
  return (major * 7) % 12;
}

const SHARP = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const FLAT = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"];

/**
 * What a note is called in a key: G sharp in E major, A flat in F minor. Notes
 * count from C = 0, and MIDI's numbers are understood. A key is written with
 * the fewer signs, so this is also how the key itself is spelled.
 */
export function noteName(note: number, k: Key): string {
  const sharps = wheel(k) < (k.minor ? 6 : 7);
  return (sharps ? SHARP : FLAT)[((note % 12) + 12) % 12] as string;
}

/** A key as it is written in print: "C# major" is "Db major". What is no key comes back as it is. */
export function writtenKey(name: string): string {
  const k = parseKey(name);
  return k ? `${noteName(k.tonic, k)} ${k.minor ? "minor" : "major"}` : name;
}

/**
 * The seven notes by their names, what a sharp and a flat are called, and the two kinds of key.
 * `first`: the sharp or flat is said before the note, as in Japanese (嬰ハ短調) and Chinese (升C小调).
 */
const CALLED: Record<
  string,
  [notes: string, sharp: string, flat: string, major: string, minor: string, first?: true]
> = {
  fr: ["do ré mi fa sol la si", " dièse", " bémol", " majeur", " mineur"],
  es: ["do re mi fa sol la si", " sostenido", " bemol", " mayor", " menor"],
  pt: ["dó ré mi fá sol lá si", " sustenido", " bemol", " maior", " menor"],
  ru: ["до ре ми фа соль ля си", "-диез", "-бемоль", " мажор", " минор"],
  // the names of the notes from C: ハニホヘトイロ
  ja: ["ハ ニ ホ ヘ ト イ ロ", "嬰", "変", "長調", "短調", true],
  zh: ["C D E F G A B", "升", "降", "大调", "小调", true],
};

/**
 * A key as people say it where they speak `lang`: "Eb major" is "Es-Dur" and
 * "mi bémol majeur". German has its own names, and they are no matter of taste:
 * its B is our B flat, and our B is its H. Russian, Japanese and Chinese have
 * theirs too: "ми-бемоль мажор", "変ホ長調", "降E大调". A language without names
 * of its own here gets the English ones. `moved`: so many semitones up or down.
 * What is no key comes back empty.
 */
export function keyCalled(name: string, lang = "en", moved = 0): string {
  const k = parseKey(name);
  if (!k) return "";
  const at: Key = { ...k, tonic: (((k.tonic + Math.round(moved)) % 12) + 12) % 12 };
  const note = noteName(at.tonic, at);
  const [letter, sign] = [note[0] as string, note[1]];
  if (/^de/i.test(lang)) {
    const stem = letter === "B" ? "H" : letter;
    const said = !sign
      ? stem
      : sign === "#"
        ? `${stem}is`
        : letter === "B"
          ? "B"
          : `${stem}${/[AE]/.test(stem) ? "" : "e"}s`;
    return at.minor ? `${said.toLowerCase()}-Moll` : `${said}-Dur`;
  }
  const theirs = CALLED[lang.slice(0, 2).toLowerCase()];
  if (!theirs) return `${note} ${at.minor ? "minor" : "major"}`;
  const [notes, sharp, flat, major, minor, first] = theirs;
  const own = notes.split(" ")["CDEFGAB".indexOf(letter)] as string;
  const signed = sign === "#" ? sharp : sign ? flat : "";
  return (first ? signed + own : own + signed) + (at.minor ? minor : major);
}

/** Whether a note is one of the seven of a key. */
export function inKey(note: number, k: Key): boolean {
  const step = (((note - k.tonic) % 12) + 12) % 12;
  return ([...(k.minor ? MINOR : MAJOR)] as number[]).includes(step);
}

/** The nearest note of the key, so that a hand which knows no key cannot play a wrong one. */
export function intoKey(note: number, k: Key): number {
  const n = Math.round(note);
  return [n, n - 1, n + 1].find((x) => inKey(x, k)) as number;
}

/** The DJ's name for a key: "8B" is C major, "8A" is A minor. */
export function camelot(k: Key): string {
  return `${((wheel(k) + 7) % 12) + 1}${k.minor ? "A" : "B"}`;
}

/** 0 = the same key; 1 = one step round the wheel, or major against its relative minor; 7 = as far as it goes. */
export function keyDistance(a: Key, b: Key): number {
  const d = Math.abs(wheel(a) - wheel(b));
  return Math.min(d, 12 - d) + (a.minor === b.minor ? 0 : 1);
}
