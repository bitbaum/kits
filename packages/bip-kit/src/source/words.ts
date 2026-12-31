/**
 * The words of a text that carry what it says, for telling what a new text
 * adds to an old one and what it leaves out. Rough on purpose: it only has to
 * tell "brings nothing" and "drops most of it" from an ordinary correction,
 * and a person looks at every proposal after it.
 */

/** Words that join a sentence and say nothing by themselves. */
const JOINING = new Set(
  (
    "the and for are was were not but with from this that these those have has had will would " +
    "can could its our your their his her you they them who how what when where which while " +
    "into onto than then also only very more most some such any all each every other over " +
    "about been being does did done may might must shall should there here just"
  ).split(" "),
);

/** 1'200 and 1,200 are the number 1200. */
const oneNumber = (text: string): string => text.replace(/(\d)[.,'’](?=\d{3}(?!\d))/g, "$1");

/** A plural and its singular are one word. */
const stem = (word: string): string => (word.length > 3 ? word.replace(/s$/, "") : word);

/** The meaning-carrying words of a text: three letters or more, or a number. */
export function contentWords(text: string): Set<string> {
  const words = oneNumber(text.normalize("NFKC").toLowerCase()).match(/[\p{L}\p{N}]+/gu) ?? [];
  return new Set(
    words.filter((word) => (/\d/.test(word) || word.length >= 3) && !JOINING.has(word)).map(stem),
  );
}

/** A text in its sentences. A line break ends one too. */
export function sentences(text: string): string[] {
  return text
    .split(/(?<=[.!?])\s+|\n+/)
    .map((sentence) => sentence.trim())
    .filter(Boolean);
}
