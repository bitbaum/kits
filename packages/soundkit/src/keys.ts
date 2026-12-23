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

const LETTER: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** "C# minor", "Eb major", "F♯ minor", "D flat major", "Am" and "G" are understood; anything else is null. */
export function parseKey(name: string): Key | null {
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

/** The DJ's name for a key: "8B" is C major, "8A" is A minor. */
export function camelot(k: Key): string {
  return `${((wheel(k) + 7) % 12) + 1}${k.minor ? "A" : "B"}`;
}

/** 0 = the same key; 1 = one step round the wheel, or major against its relative minor; 7 = as far as it goes. */
export function keyDistance(a: Key, b: Key): number {
  const d = Math.abs(wheel(a) - wheel(b));
  return Math.min(d, 12 - d) + (a.minor === b.minor ? 0 : 1);
}
