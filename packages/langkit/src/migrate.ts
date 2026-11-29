/**
 * From a hand-written copy table to ICU messages.
 *
 * The tables this replaces (BiasLens `rewrite-copy.ts`, Heidi's dictionaries)
 * hold strings and small functions: `(name) => \`Write ${name}’s answer\``.
 * A function that only places its arguments in a sentence is a message with
 * placeholders, and this writes it as one. A function that decides something
 * (`count === 1 ? '' : 's'`) is a plural or a select, which a person writes;
 * it is listed in `manual`, never guessed.
 */
import type { MessageTree } from "./messages.js";

/** Text as a literal in an ICU message: apostrophes, braces and tags quoted. */
export function escapeIcu(text: string): string {
  return text.replace(/'/g, "''").replace(/[{}<>]+/g, (run) => `'${run}'`);
}

function parameters(fn: (...args: never[]) => unknown): string[] | null {
  const source = fn.toString();
  const match = source.match(
    /^\s*(?:async\s+)?(?:function\b[^(]*)?\(([^)]*)\)|^\s*([A-Za-z_$][\w$]*)\s*=>/,
  );
  if (!match) return null;
  const list = (match[1] ?? match[2] ?? "").trim();
  if (!list) return [];
  const names = list.split(",").map((p) =>
    p
      .trim()
      .replace(/[:=].*$/s, "")
      .trim(),
  );
  return names.every((n) => /^[A-Za-z_$][\w$]*$/.test(n)) ? names : null;
}

const DECIDES = /\?|\bif\b|\bswitch\b|&&|\|\||\.(map|join|length|to[A-Z]\w*)\b/;

export interface IcuDraft {
  messages: MessageTree;
  /** Dotted keys of functions to write by hand; absent from `messages`. */
  manual: string[];
}

export function toIcu(table: Record<string, unknown>, prefix = ""): IcuDraft {
  const messages: MessageTree = {};
  const manual: string[] = [];
  for (const [key, value] of Object.entries(table)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (typeof value === "string") {
      messages[key] = escapeIcu(value);
    } else if (typeof value === "function") {
      const fn = value as (...args: string[]) => unknown;
      const names = parameters(fn);
      const body = fn.toString().replace(/^[^=]*=>/, "");
      if (!names || DECIDES.test(body)) {
        manual.push(path);
        continue;
      }
      // Private-use characters stand in for each argument, so the sentence can
      // be escaped as a literal before the placeholders are written in.
      const mark = (i: number) => String.fromCharCode(0xe000 + i);
      const out = fn(...names.map((_, i) => mark(i)));
      if (typeof out !== "string") {
        manual.push(path);
        continue;
      }
      messages[key] = escapeIcu(out).replace(
        /[-]/g,
        (c) => `{${names[c.charCodeAt(0) - 0xe000]}}`,
      );
    } else if (value && typeof value === "object" && !Array.isArray(value)) {
      const inner = toIcu(value as Record<string, unknown>, path);
      messages[key] = inner.messages;
      manual.push(...inner.manual);
    } else {
      manual.push(path);
    }
  }
  return { messages, manual };
}
