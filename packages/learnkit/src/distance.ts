/**
 * A sound rule of the taught variety as a substitution on the sibling's
 * spelling: «k → ch». Null for anything that is not `from → to`.
 */
export type Substitution = { from: string; to: string };

export function parseRule(rule: string): Substitution | null {
  const parts = rule.split("→");
  if (parts.length !== 2) return null;
  const from = parts[0]!.trim().toLocaleLowerCase();
  const to = parts[1]!.trim().toLocaleLowerCase();
  if (!from || !to || from === to) return null;
  return { from, to };
}

/** Levenshtein. Small strings only — these are single words. */
export function distance(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;

  let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    for (let j = 1; j <= b.length; j++) {
      current[j] = Math.min(
        previous[j]! + 1,
        current[j - 1]! + 1,
        previous[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
    previous = current;
  }
  return previous[b.length]!;
}

/**
 * HOW FAR A WORD OF THE TAUGHT VARIETY IS FROM ITS SIBLING — the one classification.
 *
 * A speaker of the sibling meets three kinds of word (the examples are Zurich German met from German), and they are not
 * equally hard:
 *
 *   same / close  `Hund`, `schlafe` — the sibling gives it away.
 *   rule          `Chind`, `Huus` — free once you know one sound rule of the
 *                 pack (k → ch, au → uu …), and not before.
 *   far           `nöd`, `öppis`, `mir` for «wir» — nothing in the sibling leads
 *                 there; it has to be learned.
 *   trap          `Estrich` — looks like the sibling and means something else (the
 *                 pack's `mistakenFor`). The hardest of all, because the
 *                 learner is sure.
 *
 * Measured, not judged: relative spelling distance to each of the sibling's glosses, with
 * and without the pack's own correspondences applied. Relative, because one
 * letter in `tue`/`tun` is a third of the word and in `Schwöschter`/
 * `Schwester` is nothing. The vocabulary page's ranking ("guessable"), every
 * exercise's level and the learner's progress by level all read THIS.
 */
export type Closeness = "same" | "close" | "rule" | "far" | "trap";

/** The three levels a learner sees: like the sibling, by a rule, different. */
export type Level = 1 | 2 | 3;

/** Distance per letter at or below which the sibling gives the word away. */
export const GUESSABLE_AT = 0.25;

type Rules = readonly { rule: string }[];

/**
 * What a word is measured against: the sibling's sound rules, and the locale
 * its letters are folded by. Both are the pack's; see `yardstickOf`.
 */
export type Yardstick = { rules: Rules; locale: string };

export function yardstickOf(pack: {
  correspondences: Rules;
  orthography: { locale: string };
}): Yardstick {
  // Only the rule itself: a correspondence also carries prose for the model.
  return {
    rules: pack.correspondences.map(({ rule }) => ({ rule })),
    locale: pack.orthography.locale,
  };
}

function fold(text: string, locale: string): string {
  return text.normalize("NFC").trim().toLocaleLowerCase(locale);
}

function ratio(a: string, b: string): number {
  return distance(a, b) / Math.max(a.length, b.length, 1);
}

/** Every spelling the sibling can take once the pack's sound rules are applied. */
function ruled(gloss: string, rules: Rules): string[] {
  let spellings = [gloss];
  for (const sub of rules.map((c) => parseRule(c.rule)).filter((s) => s !== null)) {
    spellings = spellings.flatMap((s) =>
      s.includes(sub.from) ? [s, s.replaceAll(sub.from, sub.to)] : [s],
    );
  }
  return spellings.slice(1);
}

export function closenessOf(
  word: { target: string; bridge: string; mistakenFor?: string },
  { rules, locale }: Yardstick,
): Closeness {
  if (word.mistakenFor) return "trap";
  const target = fold(word.target, locale);
  const glosses = word.bridge
    .split(/[,(;/]/)
    .map((g) => fold(g, locale))
    .filter(Boolean);
  let best: Closeness = "far";
  for (const gloss of glosses) {
    if (gloss === target) return "same";
    if (ratio(target, gloss) <= GUESSABLE_AT || droppedEnding(target, gloss)) best = "close";
    else if (best === "far" && ruled(gloss, rules).some((s) => ratio(target, s) <= GUESSABLE_AT))
      best = "rule";
  }
  return best;
}

/**
 * The sibling's word with its ending dropped — `au` for «auch», `no` for «noch»,
 * `mache` for «machen». Zurich German, the example, drops a final -ch or -n all the time,
 * and by letter count a two-letter word missing two letters looks half
 * different when the sibling gives it straight away.
 */
function droppedEnding(target: string, gloss: string): boolean {
  return target.length >= 2 && gloss.startsWith(target) && gloss.length - target.length <= 2;
}

export function levelOf(closeness: Closeness): Level {
  if (closeness === "same" || closeness === "close") return 1;
  if (closeness === "rule") return 2;
  return 3;
}

const WORD = /[\p{L}\p{M}'’-]+/gu;

/**
 * A whole sentence's level: by the share of its words that nothing in
 * the sibling's sentence gives away. All of them guessable is level 1; up to a
 * third far is level 2; more is level 3. A rule-only word counts half.
 */
export function sentenceLevel(target: string, bridge: string, by: Yardstick): Level {
  const words = (target.match(WORD) ?? []).map((w) => fold(w, by.locale));
  const german = (bridge.match(WORD) ?? []).map((w) => fold(w, by.locale));
  if (words.length === 0) return 1;
  let cost = 0;
  for (const word of words) {
    const c = german.reduce<Closeness>((best, g) => {
      const here = closenessOf({ target: word, bridge: g }, by);
      const order: Closeness[] = ["same", "close", "rule", "far"];
      return order.indexOf(here) < order.indexOf(best) ? here : best;
    }, "far");
    cost += c === "far" ? 1 : c === "rule" ? 0.5 : 0;
  }
  const share = cost / words.length;
  if (share === 0) return 1;
  return share <= 1 / 3 ? 2 : 3;
}

/**
 * The one sound rule that turns the sibling's word into this word, with the pack's
 * own example — «k → ch», as in Kind → Chind — so a "rule" word can be taught
 * by its rule rather than as one more thing to remember. Undefined when no
 * single rule does it.
 */
export function ruleBehind(
  word: { target: string; bridge: string },
  rules: readonly { rule: string; bridge?: string; target?: string }[],
  locale: string,
): { rule: string; example?: string } | undefined {
  const target = fold(word.target, locale);
  const glosses = word.bridge
    .split(/[,(;/]/)
    .map((g) => fold(g, locale))
    .filter(Boolean);
  for (const r of rules) {
    if (!parseRule(r.rule)) continue;
    if (glosses.some((gloss) => ruled(gloss, [r]).some((s) => ratio(target, s) <= GUESSABLE_AT))) {
      return {
        rule: r.rule,
        ...(r.bridge && r.target ? { example: `${r.bridge} → ${r.target}` } : {}),
      };
    }
  }
  return undefined;
}

/**
 * A LANGUAGE THE LEARNER KNOWS BESIDES THE SIBLING, and the word of it that
 * leads to this one (or away from it).
 *
 * Everything above measures against ONE language, the sibling the course is
 * entered from. A learner usually has more than that: somebody with French
 * meets `Velo`, `Trottoir` and `Poulet` already knowing them, and the
 * sibling's `Fahrrad` says nothing of the kind. So a word may carry its KIN:
 * per language, the word of that language a speaker will recognise in it.
 *
 * THE KIN IS DATA, NEVER A MEASUREMENT. Spelling distance to a third language
 * would find `Perron` in French «perron» and call it free, and French
 * «perron» is the steps before a house door. Whether two words of two
 * languages mean the same thing is a fact somebody checked in a dictionary,
 * so it is written in the pack with its source (`PackKin` in
 * `lib/variety/pack.ts`) and `misleads` says where the known word means
 * something else.
 *
 * Nothing here names a language: the keys are whatever tags the pack wrote,
 * and `known` is whatever the learner ticked.
 */
export type Kin = {
  /** The word of the known language. */
  word: string;
  /** Set when that word means something ELSE: what it means, in the bridge language. */
  misleads?: string;
};

/** One word's kin, by language tag. */
export type KinOf = Readonly<Record<string, Kin>>;

/** A known language and its word. */
export type Lead = { language: string; word: string };

export type Knowing = {
  /** The level for THIS learner; undefined where the item had none. */
  level: Level | undefined;
  /** A language they know gives the word away. */
  like?: Lead;
  /** A language they know leads the wrong way. */
  unlike?: Lead;
};

/**
 * A word's level for a learner who knows these languages.
 *
 *   a known language misleads   3: as with the sibling's own traps, the word
 *                               they are sure of is the hard one
 *   a known language gives it   1, unless the SIBLING already misleads on it
 *                               (level 3 stays: they have that language too)
 *   neither                     the level as measured against the sibling
 *
 * With no language known, or no kin on the word, this returns the level it
 * was given and nothing else: a learner who ticked nothing sees what they saw
 * before there was such a question.
 */
export function knowing(
  level: Level | undefined,
  kin: KinOf | undefined,
  known: readonly string[],
  siblingMisleads = false,
): Knowing {
  if (!kin || known.length === 0) return { level };
  const lead = (misleads: boolean): Lead | undefined => {
    const language = known.find((tag) => kin[tag] && Boolean(kin[tag]!.misleads) === misleads);
    return language ? { language, word: kin[language]!.word } : undefined;
  };
  const unlike = lead(true);
  const like = lead(false);
  return {
    level: unlike ? 3 : like && !siblingMisleads ? 1 : level,
    ...(like ? { like } : {}),
    ...(unlike ? { unlike } : {}),
  };
}
