export function parseRule(rule) {
    const parts = rule.split("→");
    if (parts.length !== 2)
        return null;
    const from = parts[0].trim().toLocaleLowerCase();
    const to = parts[1].trim().toLocaleLowerCase();
    if (!from || !to || from === to)
        return null;
    return { from, to };
}
/** Levenshtein. Small strings only — these are single words. */
export function distance(a, b) {
    if (a === b)
        return 0;
    if (!a.length)
        return b.length;
    if (!b.length)
        return a.length;
    let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
        const current = [i];
        for (let j = 1; j <= b.length; j++) {
            current[j] = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        }
        previous = current;
    }
    return previous[b.length];
}
/** Distance per letter at or below which the sibling gives the word away. */
export const GUESSABLE_AT = 0.25;
export function yardstickOf(pack) {
    // Only the rule itself: a correspondence also carries prose for the model.
    return {
        rules: pack.correspondences.map(({ rule }) => ({ rule })),
        locale: pack.orthography.locale,
    };
}
function fold(text, locale) {
    return text.normalize("NFC").trim().toLocaleLowerCase(locale);
}
function ratio(a, b) {
    return distance(a, b) / Math.max(a.length, b.length, 1);
}
/** Every spelling the sibling can take once the pack's sound rules are applied. */
function ruled(gloss, rules) {
    let spellings = [gloss];
    for (const sub of rules.map((c) => parseRule(c.rule)).filter((s) => s !== null)) {
        spellings = spellings.flatMap((s) => s.includes(sub.from) ? [s, s.replaceAll(sub.from, sub.to)] : [s]);
    }
    return spellings.slice(1);
}
export function closenessOf(word, { rules, locale }) {
    if (word.mistakenFor)
        return "trap";
    const target = fold(word.target, locale);
    const glosses = word.bridge
        .split(/[,(;/]/)
        .map((g) => fold(g, locale))
        .filter(Boolean);
    let best = "far";
    for (const gloss of glosses) {
        if (gloss === target)
            return "same";
        if (ratio(target, gloss) <= GUESSABLE_AT || droppedEnding(target, gloss))
            best = "close";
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
function droppedEnding(target, gloss) {
    return target.length >= 2 && gloss.startsWith(target) && gloss.length - target.length <= 2;
}
export function levelOf(closeness) {
    if (closeness === "same" || closeness === "close")
        return 1;
    if (closeness === "rule")
        return 2;
    return 3;
}
const WORD = /[\p{L}\p{M}'’-]+/gu;
/**
 * A whole sentence's level: by the share of its words that nothing in
 * the sibling's sentence gives away. All of them guessable is level 1; up to a
 * third far is level 2; more is level 3. A rule-only word counts half.
 */
export function sentenceLevel(target, bridge, by) {
    const words = (target.match(WORD) ?? []).map((w) => fold(w, by.locale));
    const german = (bridge.match(WORD) ?? []).map((w) => fold(w, by.locale));
    if (words.length === 0)
        return 1;
    let cost = 0;
    for (const word of words) {
        const c = german.reduce((best, g) => {
            const here = closenessOf({ target: word, bridge: g }, by);
            const order = ["same", "close", "rule", "far"];
            return order.indexOf(here) < order.indexOf(best) ? here : best;
        }, "far");
        cost += c === "far" ? 1 : c === "rule" ? 0.5 : 0;
    }
    const share = cost / words.length;
    if (share === 0)
        return 1;
    return share <= 1 / 3 ? 2 : 3;
}
/**
 * The one sound rule that turns the sibling's word into this word, with the pack's
 * own example — «k → ch», as in Kind → Chind — so a "rule" word can be taught
 * by its rule rather than as one more thing to remember. Undefined when no
 * single rule does it.
 */
export function ruleBehind(word, rules, locale) {
    const target = fold(word.target, locale);
    const glosses = word.bridge
        .split(/[,(;/]/)
        .map((g) => fold(g, locale))
        .filter(Boolean);
    for (const r of rules) {
        if (!parseRule(r.rule))
            continue;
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
export function knowing(level, kin, known, siblingMisleads = false) {
    if (!kin || known.length === 0)
        return { level };
    const lead = (misleads) => {
        const language = known.find((tag) => kin[tag] && Boolean(kin[tag].misleads) === misleads);
        return language ? { language, word: kin[language].word } : undefined;
    };
    const unlike = lead(true);
    const like = lead(false);
    return {
        level: unlike ? 3 : like && !siblingMisleads ? 1 : level,
        ...(like ? { like } : {}),
        ...(unlike ? { unlike } : {}),
    };
}
