/**
 * Words are left out before they are measured, and what a word matched is
 * remembered while somebody types. Neither may change what is found.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  candidates,
  createSearch,
  createVocabulary,
  editDistance,
  prefixDistance,
  typoBudget,
} from '@bitbaum/searchkit';

/** The same numbers every time: a test that fails must fail again. */
function dice(seed: number) {
  let x = seed;
  return (n: number) => {
    x = (x * 1103515245 + 12345) % 2147483648;
    return Math.floor((x / 2147483648) * n);
  };
}
// two letters of one bit ("a" and "\u0441"), one outside the basic plane, and figures
const LETTERS = [...'aeiounrstlmdkbg', '7', 'с', '𐐨'];
const wordOf = (roll: (n: number) => number, least: number, most: number) =>
  Array.from({ length: least + roll(most - least + 1) }, () => LETTERS[roll(LETTERS.length)]).join(
    ''
  );
/** One slip of the finger: a wrong letter, one too few, one too many, or two swapped. */
function slipped(word: string, roll: (n: number) => number): string {
  const w = Array.from(word);
  const at = roll(w.length);
  const other = LETTERS[roll(LETTERS.length)] as string;
  if (roll(4) === 0) w[at] = other;
  else if (roll(3) === 0) w.splice(at, 1);
  else if (roll(2) === 0) w.splice(at, 0, other);
  else if (at > 0) [w[at - 1], w[at]] = [w[at] as string, w[at - 1] as string];
  return w.join('');
}

test('no word that could be meant is left out', () => {
  const roll = dice(7);
  const vocab = createVocabulary(Array.from({ length: 900 }, () => wordOf(roll, 2, 11)));
  for (let i = 0; i < 400; i++) {
    let typed = vocab.terms[roll(vocab.terms.length)] as string;
    for (let n = roll(4); n > 0; n--) typed = slipped(typed, roll);
    const length = Array.from(typed).length;
    const budget = typoBudget(length);
    if (!budget) continue;
    const meant = vocab.terms.filter(
      term =>
        term.startsWith(typed) ||
        (term.length + budget >= length &&
          ((term.length <= length + budget && editDistance(typed, term, budget) <= budget) ||
            (term.length > length && prefixDistance(typed, term, budget) <= budget)))
    );
    const found = candidates(vocab, typed, { limit: Infinity }).map(c => c.term);
    assert.deepEqual(found.sort(), meant.sort(), typed);
  }
});

test('typing on finds what a search that begins anew finds', () => {
  const roll = dice(11);
  const items = Array.from({ length: 120 }, () => ({
    title: `${wordOf(roll, 3, 9)} ${wordOf(roll, 2, 8)}`,
    by: wordOf(roll, 4, 10),
  }));
  const spec = {
    fields: [
      { name: 'title', get: (t: (typeof items)[number]) => t.title },
      { name: 'by', get: (t: (typeof items)[number]) => t.by },
    ],
    // a spelling rule makes words shorter than they were written: "ee" is "e"
    normalize: (w: string) => w.replace(/(.)\1/gu, '$1'),
  };
  const kept = createSearch(items, spec);
  for (let i = 0; i < 25; i++) {
    const { title, by } = items[roll(items.length)] as (typeof items)[number];
    const line = `${slipped(title, roll)} ${by}`;
    for (let n = 1; n <= line.length; n++) {
      const typed = line.slice(0, n);
      const hits = (s: typeof kept) =>
        s.search(typed).map(h => [h.index, h.typos, h.words, h.matches]);
      assert.deepEqual(hits(kept), hits(createSearch(items, spec)), typed);
    }
  }
});
