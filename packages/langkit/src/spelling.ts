/**
 * Regional spelling as a transform, not a second translation.
 *
 * Swiss Standard German is German with "ss" where Germany writes "ß" and
 * «guillemets» where Germany writes „low-high“ quotes. Nothing else differs
 * that a rule can state, so one German table serves both readers and the Swiss
 * one is derived. The two replacements are the ones BiasLens ships
 * (bitbaum/biaslens src/lib/config/languages.ts, `localizeSpelling`), so a
 * table moved here reads the same afterwards.
 */
export type Spelling = (text: string) => string;

/** German → Swiss Standard German: ß → ss, „…“ → «…». */
export const swissGerman: Spelling = (text) =>
  text.replace(/ß/g, "ss").replace(/„([^„“”\n]*)[“”]/g, "«$1»");

/**
 * Every string in a message tree through `spell`. Functions are wrapped, so a
 * hand-written copy table (strings and `(name) => …` entries) can be spelled
 * before it is converted to ICU messages; anything else is left as it is.
 */
export function spellTree<T>(tree: T, spell: Spelling): T {
  const walk = (value: unknown): unknown => {
    if (typeof value === "string") return spell(value);
    if (typeof value === "function") {
      const fn = value as (...args: unknown[]) => unknown;
      return (...args: unknown[]) => walk(fn(...args));
    }
    if (Array.isArray(value)) return value.map(walk);
    if (value && typeof value === "object") {
      return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, walk(item)]));
    }
    return value;
  };
  return walk(tree) as T;
}
