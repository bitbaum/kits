/**
 * Does every language say everything the source says?
 *
 * The fleet had this as a copied test (`i18n/parity.test.ts` in the app
 * template and six apps) that found a message's arguments with a regular
 * expression. Here the messages are parsed as what they are — ICU
 * MessageFormat, by FormatJS's parser — so a broken plural is a finding and a
 * `{` inside a plural branch is not mistaken for an argument.
 *
 * A finding is one of:
 *   missing    the source has the key, the language does not
 *   extra      the language has a key the source does not (nobody can see it)
 *   empty      the message is blank where the source's is not
 *   syntax     the message is not valid ICU MessageFormat
 *   arguments  the message takes different arguments than the source's
 *   plural     a plural lacks a form this language needs (Russian: one, few, many)
 *   spelling   a character the language's spelling rule forbids (ß in Swiss German)
 */
import { parse, TYPE, type MessageFormatElement } from "@formatjs/icu-messageformat-parser";
import type { MessageTree } from "./messages.js";

export type ProblemKind =
  "missing" | "extra" | "empty" | "syntax" | "arguments" | "plural" | "spelling";

export interface Problem {
  locale: string;
  key: string;
  kind: ProblemKind;
  detail: string;
}

export interface CheckOptions {
  /** The language every other one is compared with. */
  source: string;
  /** One message tree per language, the source's included. */
  tables: Record<string, MessageTree>;
  /**
   * Namespaces (key prefixes) not translated yet, for all languages or per
   * language. Their keys may be missing; everything else is still checked.
   * Taking a name out of this list is how a translation becomes required.
   */
  pending?: readonly string[] | Record<string, readonly string[]>;
  /** Languages written in Swiss spelling: a "ß" in one is a finding. */
  swiss?: readonly string[];
}

export interface CheckResult {
  ok: boolean;
  problems: Problem[];
  /** Messages per language, for the report line. */
  counts: Record<string, number>;
}

/** Every message of a tree by its dotted key. */
export function leaves(tree: MessageTree, prefix = ""): Map<string, string> {
  const out = new Map<string, string>();
  for (const [key, value] of Object.entries(tree)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (typeof value === "string") out.set(path, value);
    else if (value && typeof value === "object") {
      for (const [k, v] of leaves(value, path)) out.set(k, v);
    }
  }
  return out;
}

interface Shape {
  /** The name of each argument and `<tag>`, sorted. A translation may format
   *  an argument differently (no plural in Japanese); it may not drop one. */
  args: string[];
  plurals: { arg: string; ordinal: boolean; forms: string[] }[];
}

function shapeOf(message: string): Shape {
  const args = new Set<string>();
  const plurals: Shape["plurals"] = [];
  const walk = (elements: MessageFormatElement[]) => {
    for (const el of elements) {
      if (el.type === TYPE.literal || el.type === TYPE.pound) continue;
      args.add(el.type === TYPE.tag ? `<${el.value}>` : el.value);
      if (el.type === TYPE.plural) {
        plurals.push({
          arg: el.value,
          ordinal: el.pluralType === "ordinal",
          forms: Object.keys(el.options),
        });
      }
      if (el.type === TYPE.plural || el.type === TYPE.select) {
        for (const option of Object.values(el.options)) walk(option.value);
      }
      if (el.type === TYPE.tag) walk(el.children);
    }
  };
  walk(parse(message));
  return { args: [...args].sort(), plurals };
}

/**
 * The plural forms a language needs for the counts a page actually shows.
 *
 * Not every CLDR category: French has `many`, but only for whole millions,
 * and a message without it reads correctly (ICU falls back to `other`). So
 * the forms are those the whole numbers 0–199 select, leaving out numbers the
 * message names exactly (`=0 {…}`).
 */
function lackingForms(locale: string, ordinal: boolean, forms: string[]): string[] {
  let rules: Intl.PluralRules;
  try {
    rules = new Intl.PluralRules(locale, { type: ordinal ? "ordinal" : "cardinal" });
  } catch {
    return [];
  }
  const lacking = new Set<string>();
  for (let n = 0; n < 200; n++) {
    if (forms.includes(`=${n}`)) continue;
    const form = rules.select(n);
    if (!forms.includes(form)) lacking.add(form);
  }
  return [...lacking];
}

export function checkMessages(options: CheckOptions): CheckResult {
  const { source, tables, pending = [], swiss = [] } = options;
  const sourceTree = tables[source];
  if (!sourceTree)
    throw new Error(`langkit check: no messages for the source language "${source}".`);

  const problems: Problem[] = [];
  const counts: Record<string, number> = {};
  const sourceLeaves = leaves(sourceTree);
  const sourceShapes = new Map<string, Shape | null>();

  const isPending = (locale: string, key: string) => {
    const names = Array.isArray(pending)
      ? pending
      : ((pending as Record<string, readonly string[]>)[locale] ?? []);
    return names.some((ns: string) => key === ns || key.startsWith(`${ns}.`));
  };

  const inspect = (locale: string, key: string, message: string): Shape | null => {
    if (!message.trim()) {
      // A blank source message is the app's business (a notice only other
      // languages show); a blank translation of a sentence is a hole.
      if ((sourceLeaves.get(key) ?? "").trim()) {
        problems.push({ locale, key, kind: "empty", detail: `"${source}" says something here` });
      }
      return null;
    }
    let shape: Shape;
    try {
      shape = shapeOf(message);
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      problems.push({ locale, key, kind: "syntax", detail });
      return null;
    }
    const seen = new Set<string>();
    for (const plural of shape.plurals) {
      const lacking = lackingForms(locale, plural.ordinal, plural.forms);
      const detail = `{${plural.arg}} has no form for: ${lacking.join(", ")}`;
      if (lacking.length > 0 && !seen.has(detail)) {
        seen.add(detail);
        problems.push({ locale, key, kind: "plural", detail });
      }
    }
    if (swiss.includes(locale) && message.includes("ß")) {
      problems.push({
        locale,
        key,
        kind: "spelling",
        detail: 'Swiss spelling writes "ss", never "ß"',
      });
    }
    return shape;
  };

  counts[source] = sourceLeaves.size;
  for (const [key, message] of sourceLeaves) sourceShapes.set(key, inspect(source, key, message));

  for (const [locale, tree] of Object.entries(tables)) {
    if (locale === source) continue;
    const own = leaves(tree);
    counts[locale] = own.size;
    for (const key of sourceLeaves.keys()) {
      if (!own.has(key) && !isPending(locale, key)) {
        problems.push({ locale, key, kind: "missing", detail: `"${source}" has it` });
      }
    }
    for (const [key, message] of own) {
      if (!sourceLeaves.has(key)) {
        problems.push({ locale, key, kind: "extra", detail: `"${source}" does not have it` });
        continue;
      }
      const shape = inspect(locale, key, message);
      const wanted = sourceShapes.get(key);
      if (shape && wanted && String(shape.args) !== String(wanted.args)) {
        problems.push({
          locale,
          key,
          kind: "arguments",
          detail: `takes {${shape.args.join(", ")}}; "${source}" takes {${wanted.args.join(", ")}}`,
        });
      }
    }
  }

  return { ok: problems.length === 0, problems, counts };
}

/** The findings as lines a person reads in a failed `verify`. */
export function formatProblems(result: CheckResult): string {
  const lines = result.problems.map(
    (p) => `  ${p.locale}  ${p.kind.padEnd(9)}  ${p.key}  — ${p.detail}`,
  );
  const total = Object.entries(result.counts)
    .map(([locale, n]) => `${locale} ${n}`)
    .join(", ");
  return result.ok
    ? `langkit check: every language says what the source says (${total}).`
    : [`langkit check: ${result.problems.length} finding(s) (${total}).`, ...lines].join("\n");
}

export { findUnused, literalsOf } from "./usage.js";
export type { CodeFile, Literals, UnusedResult } from "./usage.js";
