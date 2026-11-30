/**
 * Messages no code asks for.
 *
 * A message nobody renders is a sentence translated into every language for
 * nothing, and it drifts: nobody notices when it stops being true. Finding
 * them exactly would mean running the app, because keys reach `t` through
 * namespaces (`useTranslations("Rewrite")` then `t("title")`) and through
 * variables. So this reads the string literals in the code and counts a key
 * as asked for when:
 *
 *   - the whole key is a literal (`t("Rewrite.title")`), or
 *   - it splits into a namespace and a rest that are both literals
 *     (`"Rewrite"` … `"title"`, or `"Rewrite.notes"` … `"close"`), or
 *   - a literal ending in a dot, or the fixed start of a template literal,
 *     opens a run of keys built at run time (`` t(`forms.${form}`) ``), or
 *   - a template literal ends one (`` t(`${g.key}.body`) ``) and the segment
 *     before it is a literal or a property name (`key: "money"`, or
 *     `{ money: … }` → `Security.money.body`), or
 *   - it is an item of a list whose key is asked for (`trust.0`, `trust.1`
 *     when `"trust"` is), or anything under a key read whole with `.raw(…)`
 *     (`t.raw("mega")` → `mega.programmes.0.label`).
 *
 * It errs towards "asked for": a common word anywhere in the code keeps a
 * message. What it reports is therefore worth reading, and is a report, not
 * a failure, unless the app asks for one.
 */
import { leaves } from "./check.js";
import type { MessageTree } from "./messages.js";

export interface CodeFile {
  path: string;
  text: string;
}

export interface Literals {
  /** Every complete string, and every static part of a template literal. */
  strings: Set<string>;
  /** Starts of keys built at run time: `"forms."`, `` `forms.${…}` ``. */
  dynamic: Set<string>;
  /** Ends of keys built at run time: `` `${…}.body` `` gives `.body`. */
  endings?: Set<string>;
  /** Keys read whole, as a subtree: `t.raw("mega")`. */
  raw?: Set<string>;
  /** Property names written bare: `{ passkeys: "planned" }`. */
  names?: Set<string>;
}

/**
 * The string literals of JavaScript or TypeScript source, comments skipped.
 * A small scanner rather than a regular expression, so an apostrophe in a
 * comment ("don't") cannot pair with a quote three lines down.
 */
/** A string that is the start of a key glued to a variable: `"forms." + kind`. */
const KEY_START = /^[\w-]+(?:\.[\w-]+)*\.$/;
/** A template's fixed start before `${`: `forms.`, `status_`, `nav.item`. */
const TEMPLATE_START = /^[\w-]+(?:\.[\w-]*)*$/;

export function literalsOf(
  source: string,
  into: Literals = { strings: new Set(), dynamic: new Set(), endings: new Set() },
): Literals {
  const endings = (into.endings ??= new Set());
  const raw = (into.raw ??= new Set());
  const names = (into.names ??= new Set());
  for (const m of source.matchAll(/[{,]\s*([A-Za-z_$][\w$]*)\s*:/g)) if (m[1]) names.add(m[1]);
  for (const m of source.matchAll(/\.raw\(\s*(["'`])([\w.-]+)\1/g)) if (m[2]) raw.add(m[2]);
  const n = source.length;
  let i = 0;
  // Brace depth inside each open `${…}`, innermost last.
  const templates: number[] = [];
  let depth = 0;

  const readQuoted = (quote: string) => {
    let out = "";
    i++;
    while (i < n && source[i] !== quote && source[i] !== "\n") {
      if (source[i] === "\\" && i + 1 < n) {
        out += source[i + 1];
        i += 2;
      } else out += source[i++];
    }
    i++;
    into.strings.add(out);
    if (KEY_START.test(out)) into.dynamic.add(out);
  };

  // Reads template text up to the closing backtick or the next `${`.
  const readTemplate = (first: boolean) => {
    let out = "";
    while (i < n && source[i] !== "`") {
      if (source[i] === "\\" && i + 1 < n) {
        out += source[i + 1];
        i += 2;
      } else if (source[i] === "$" && source[i + 1] === "{") {
        if (first && TEMPLATE_START.test(out)) into.dynamic.add(out);
        if (out) into.strings.add(out);
        i += 2;
        templates.push(depth);
        depth = 0;
        return;
      } else out += source[i++];
    }
    i++;
    if (out) into.strings.add(out);
    if (!first && /^\.[\w.]+$/.test(out)) endings.add(out);
  };

  while (i < n) {
    const c = source[i];
    const next = source[i + 1];
    if (c === "/" && next === "/") {
      while (i < n && source[i] !== "\n") i++;
    } else if (c === "/" && next === "*") {
      const end = source.indexOf("*/", i + 2);
      i = end < 0 ? n : end + 2;
    } else if (c === "'" || c === '"') {
      readQuoted(c);
    } else if (c === "`") {
      i++;
      readTemplate(true);
    } else if (c === "{") {
      depth++;
      i++;
    } else if (c === "}") {
      i++;
      if (depth === 0 && templates.length > 0) {
        depth = templates.pop() ?? 0;
        readTemplate(false);
      } else depth = Math.max(0, depth - 1);
    } else i++;
  }
  return into;
}

export interface UnusedResult {
  /** Keys of the source table no code appears to ask for. */
  unused: string[];
  /** Messages in the source table. */
  total: number;
}

export function findUnused(source: MessageTree, code: readonly CodeFile[]): UnusedResult {
  const literals: Literals = {
    strings: new Set(),
    dynamic: new Set(),
    endings: new Set(),
    raw: new Set(),
    names: new Set(),
  };
  for (const file of code) literalsOf(file.text, literals);
  const { strings, dynamic } = literals;
  const endings = literals.endings ?? new Set<string>();
  const raw = literals.raw ?? new Set<string>();
  const names = literals.names ?? new Set<string>();

  /** `path` is read whole: `t.raw("mega")` in namespace `nav` covers `nav.mega`. */
  const readWhole = (path: string): boolean => {
    if (raw.has(path)) return true;
    const parts = path.split(".");
    for (let cut = 1; cut < parts.length; cut++) {
      if (strings.has(parts.slice(0, cut).join(".")) && raw.has(parts.slice(cut).join("."))) {
        return true;
      }
    }
    return false;
  };

  const asked = (key: string): boolean => {
    // An item of a list (`trust.0`, `cards.1.title`) is asked for when its
    // list is: `t.raw("cards")` returns all of it.
    const item = key.match(/^(.*?)\.\d+(?:\.|$)/);
    if (item?.[1] && asked(item[1])) return true;
    const parts = key.split(".");
    for (let end = parts.length - 1; end > 0; end--) {
      if (readWhole(parts.slice(0, end).join("."))) return true;
    }
    if (strings.has(key)) return true;
    for (let cut = 1; cut < parts.length; cut++) {
      const namespace = parts.slice(0, cut).join(".");
      const rest = parts.slice(cut).join(".");
      if (strings.has(namespace) && strings.has(rest)) return true;
    }
    for (const start of dynamic) {
      if (key.startsWith(start) || key.includes(`.${start}`)) return true;
    }
    for (const end of endings) {
      if (!key.endsWith(end)) continue;
      const head = key.slice(0, -end.length).split(".");
      const middle = head.pop();
      const namespace = head.join(".");
      if (
        middle &&
        (strings.has(middle) || names.has(middle)) &&
        (!namespace || strings.has(namespace))
      ) {
        return true;
      }
    }
    return false;
  };

  const keys = [...leaves(source).keys()];
  return { unused: keys.filter((key) => !asked(key)), total: keys.length };
}
