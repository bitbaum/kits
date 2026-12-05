/**
 * A sound rule of the taught variety as a substitution on the sibling's
 * spelling: «k → ch». Null for anything that is not `from → to`.
 */
export type Substitution = {
    from: string;
    to: string;
};
export declare function parseRule(rule: string): Substitution | null;
/** Levenshtein. Small strings only — these are single words. */
export declare function distance(a: string, b: string): number;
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
export declare const GUESSABLE_AT = 0.25;
type Rules = readonly {
    rule: string;
}[];
/**
 * What a word is measured against: the sibling's sound rules, and the locale
 * its letters are folded by. Both are the pack's; see `yardstickOf`.
 */
export type Yardstick = {
    rules: Rules;
    locale: string;
};
export declare function yardstickOf(pack: {
    correspondences: Rules;
    orthography: {
        locale: string;
    };
}): Yardstick;
export declare function closenessOf(word: {
    target: string;
    bridge: string;
    mistakenFor?: string;
}, { rules, locale }: Yardstick): Closeness;
export declare function levelOf(closeness: Closeness): Level;
/**
 * A whole sentence's level: by the share of its words that nothing in
 * the sibling's sentence gives away. All of them guessable is level 1; up to a
 * third far is level 2; more is level 3. A rule-only word counts half.
 */
export declare function sentenceLevel(target: string, bridge: string, by: Yardstick): Level;
/**
 * The one sound rule that turns the sibling's word into this word, with the pack's
 * own example — «k → ch», as in Kind → Chind — so a "rule" word can be taught
 * by its rule rather than as one more thing to remember. Undefined when no
 * single rule does it.
 */
export declare function ruleBehind(word: {
    target: string;
    bridge: string;
}, rules: readonly {
    rule: string;
    bridge?: string;
    target?: string;
}[], locale: string): {
    rule: string;
    example?: string;
} | undefined;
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
export type Lead = {
    language: string;
    word: string;
};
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
export declare function knowing(level: Level | undefined, kin: KinOf | undefined, known: readonly string[], siblingMisleads?: boolean): Knowing;
export {};
