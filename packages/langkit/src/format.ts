/**
 * One ICU message formatted with nothing but `Intl`: for a static page, a
 * plain-JS widget or a build script, where next-intl's runtime is not there.
 *
 * It reads the same messages use-intl reads (arguments, `plural` with `=n`,
 * `offset` and `#`, `selectordinal`, `select`, `number`, `date`, `time`,
 * quoting with `'`, `<tags>`), and one thing use-intl does not: numbered
 * placeholders, `<0>…</0>` and `<1/>`, the shape of messages extracted from
 * HTML (react-i18next's `<Trans>` writes them too). Where both read a message
 * they format it the same: `test/format.test.js` runs one table through both.
 *
 * No imports, so `dist/format.js` is the whole thing; `dist/format.global.js`
 * is the same code for a `<script>` tag, as `langkit.format` and
 * `langkit.createFormatter`.
 *
 * The result is text. A tag with a function value becomes what the function
 * returns; a tag without one is kept as written, around its formatted words.
 * Escape values before putting the result into `innerHTML`.
 */

/** A value a message may be given. A function formats a tag: `b: (words) => …`. */
export type FormatValue =
  string | number | bigint | boolean | Date | null | undefined | ((chunks: string) => string);

export type FormatValues = Record<string, FormatValue>;

export interface FormatOptions {
  /** For `{d, date}` and `{d, time}`. Default: the reader's. */
  timeZone?: string;
}

/** A parsed message. `start`/`end` are offsets into the source, for tools that edit it. */
export type Part =
  | { kind: "text"; value: string; start: number; end: number }
  | { kind: "pound"; start: number; end: number }
  | { kind: "arg"; name: string; type?: string; style?: string; start: number; end: number }
  | {
      kind: "plural";
      name: string;
      ordinal: boolean;
      offset: number;
      options: Record<string, Part[]>;
      start: number;
      end: number;
    }
  | { kind: "select"; name: string; options: Record<string, Part[]>; start: number; end: number }
  | { kind: "tag"; name: string; children: Part[]; start: number; end: number }
  | { kind: "void"; name: string; start: number; end: number };

const NAME = /[^\s{}<>,#'=:/]+/y;
// A tag is `<name>`, `</name>` or `<name/>`; a number is a name here. Any
// other `<` is a character ("a <3 b", "x < y").
const OPEN = /<([A-Za-z0-9][\w.-]*)\s*(\/?)>/y;
const CLOSE = /<\/([A-Za-z0-9][\w.-]*)\s*>/y;
const WORD = /[A-Za-z]+/y;
const KEY = /=?-?\d+(?:\.\d+)?|[^\s{}]+/y;
const SPACE = /\s*/y;

/** The parts of one ICU message. Throws a SyntaxError naming where it broke. */
export function parseMessage(src: string): Part[] {
  let i = 0;
  const fail = (what: string): never => {
    throw new SyntaxError(`langkit: ${what} at ${i} in "${src}"`);
  };
  const match = (re: RegExp): string => {
    re.lastIndex = i;
    const m = re.exec(src);
    if (!m) return "";
    i += m[0].length;
    return m[0];
  };
  const peek = (re: RegExp): RegExpExecArray | null => {
    re.lastIndex = i;
    return re.exec(src);
  };
  const space = () => match(SPACE);
  const expect = (ch: string) => {
    if (src[i] !== ch) fail(`expected "${ch}"`);
    i++;
  };

  const message = (depth: number, inPlural: boolean, closing?: string): Part[] => {
    const parts: Part[] = [];
    const text = (value: string, start: number) => {
      const last = parts[parts.length - 1];
      if (last?.kind === "text") {
        last.value += value;
        last.end = i;
      } else parts.push({ kind: "text", value, start, end: i });
    };
    while (i < src.length) {
      const start = i;
      const c = src[i]!;
      const next = src[i + 1];
      if (c === "}" && depth > 0) break;
      if (c === "{") {
        parts.push(argument(depth));
      } else if (c === "#" && inPlural) {
        i++;
        parts.push({ kind: "pound", start, end: i });
      } else if (c === "<" && peek(CLOSE)) {
        const [whole, name] = peek(CLOSE)!;
        if (closing === undefined) fail(`</${name}> closes nothing`);
        if (name !== closing) fail(`expected </${closing}>`);
        i += whole.length;
        return parts;
      } else if (c === "<" && peek(OPEN)) {
        const [whole, name = "", self] = peek(OPEN)!;
        i += whole.length;
        if (self) parts.push({ kind: "void", name, start, end: i });
        else {
          const children = message(depth + 1, inPlural, name);
          parts.push({ kind: "tag", name, children, start, end: i });
        }
      } else if (c === "'" && next === "'") {
        i += 2;
        text("'", start);
      } else if (
        c === "'" &&
        next !== undefined &&
        ("{}<>".includes(next) || (next === "#" && inPlural))
      ) {
        // Quoted: literal up to the next lone apostrophe ('' inside is one).
        i++;
        let value = "";
        while (i < src.length) {
          if (src[i] === "'" && src[i + 1] === "'") {
            value += "'";
            i += 2;
          } else if (src[i] === "'") {
            i++;
            break;
          } else value += src[i++];
        }
        text(value, start);
      } else {
        i++;
        text(c, start);
      }
    }
    if (closing !== undefined) fail(`<${closing}> is never closed`);
    return parts;
  };

  const argument = (depth: number): Part => {
    const start = i;
    i++;
    space();
    const name = match(NAME);
    if (!name) fail("an argument without a name");
    space();
    if (src[i] === "}") {
      i++;
      return { kind: "arg", name, start, end: i };
    }
    expect(",");
    space();
    const type = match(WORD);
    space();
    if (type === "number" || type === "date" || type === "time") {
      let style: string | undefined;
      if (src[i] === ",") {
        i++;
        const close = src.indexOf("}", i);
        if (close < 0) fail(`{${name}} is never closed`);
        style = src.slice(i, close).trim();
        i = close;
      }
      expect("}");
      return { kind: "arg", name, type, style, start, end: i };
    }
    if (type !== "plural" && type !== "selectordinal" && type !== "select") {
      return fail(`"${type}" is not an argument type`);
    }
    expect(",");
    space();
    let offset = 0;
    if (type !== "select" && src.startsWith("offset:", i)) {
      i += "offset:".length;
      space();
      offset = Number(match(/\d+/y));
      space();
    }
    const options: Record<string, Part[]> = {};
    while (src[i] !== "}") {
      if (i >= src.length) fail(`{${name}} is never closed`);
      const key = match(KEY);
      if (!key) fail("an option without a name");
      space();
      expect("{");
      options[key] = message(depth + 1, type !== "select");
      expect("}");
      space();
    }
    i++;
    if (!options.other) fail(`{${name}, ${type}} has no "other"`);
    const end = i;
    return type === "select"
      ? { kind: "select", name, options, start, end }
      : { kind: "plural", name, ordinal: type === "selectordinal", offset, options, start, end };
  };

  return message(0, false);
}

const cache = new Map<string, Part[]>();
const intl = new Map<string, Intl.NumberFormat | Intl.DateTimeFormat | Intl.PluralRules>();

function cached<T extends Intl.NumberFormat | Intl.DateTimeFormat | Intl.PluralRules>(
  key: string,
  make: () => T,
): T {
  let found = intl.get(key) as T | undefined;
  if (!found) intl.set(key, (found = make()));
  return found;
}

const numbers = (locale: string, style?: string): Intl.NumberFormat =>
  cached(
    `n|${locale}|${style ?? ""}`,
    () =>
      new Intl.NumberFormat(
        locale,
        style === "integer"
          ? { maximumFractionDigits: 0 }
          : style === "percent"
            ? { style: "percent" }
            : {},
      ),
  );

// The styles ICU (and intl-messageformat) mean by short, medium, long, full.
const DATE: Record<string, Intl.DateTimeFormatOptions> = {
  short: { month: "numeric", day: "numeric", year: "2-digit" },
  medium: { month: "short", day: "numeric", year: "numeric" },
  long: { month: "long", day: "numeric", year: "numeric" },
  full: { weekday: "long", month: "long", day: "numeric", year: "numeric" },
};
const TIME: Record<string, Intl.DateTimeFormatOptions> = {
  short: { hour: "numeric", minute: "numeric" },
  medium: { hour: "numeric", minute: "numeric", second: "numeric" },
  long: { hour: "numeric", minute: "numeric", second: "numeric", timeZoneName: "short" },
  full: { hour: "numeric", minute: "numeric", second: "numeric", timeZoneName: "short" },
};

// Own keys only: a select value of "constructor" is not Object.prototype's.
const option = (options: Record<string, Part[]>, key: string): Part[] | undefined =>
  Object.hasOwn(options, key) ? options[key] : undefined;

function render(
  src: string,
  parts: Part[],
  values: FormatValues,
  locale: string,
  options: FormatOptions,
  count?: number,
): string {
  let out = "";
  for (const part of parts) {
    if (part.kind === "text") {
      out += part.value;
      continue;
    }
    if (part.kind === "pound") {
      out += count === undefined ? "#" : numbers(locale).format(count);
      continue;
    }
    const given = Object.hasOwn(values, part.name);
    const value = given ? values[part.name] : undefined;
    if (part.kind === "tag") {
      const inner = render(src, part.children, values, locale, options, count);
      out += typeof value === "function" ? value(inner) : `<${part.name}>${inner}</${part.name}>`;
      continue;
    }
    if (part.kind === "void") {
      out +=
        typeof value === "function"
          ? value("")
          : value === undefined || value === null
            ? `<${part.name}/>`
            : String(value);
      continue;
    }
    // A value that was not given shows the argument as written, never "undefined".
    if (!given || typeof value === "function") {
      out += src.slice(part.start, part.end);
      continue;
    }
    if (part.kind === "arg") {
      if (part.type === "number") {
        out += numbers(locale, part.style).format(Number(value));
      } else if (part.type === "date" || part.type === "time") {
        const styles = part.type === "date" ? DATE : TIME;
        const style = styles[part.style ?? ""] ?? (part.type === "date" ? {} : TIME.medium);
        const key = `d|${locale}|${part.type}|${part.style ?? ""}|${options.timeZone ?? ""}`;
        const dates = cached(
          key,
          () => new Intl.DateTimeFormat(locale, { ...style, timeZone: options.timeZone }),
        );
        out += dates.format(value instanceof Date ? value : new Date(value as string | number));
      } else {
        // As intl-messageformat: a string or number as written, anything else falsy as nothing.
        const kept = ["string", "number", "bigint"].includes(typeof value) || value;
        out += kept ? String(value) : "";
      }
      continue;
    }
    if (part.kind === "select") {
      const chosen = option(part.options, String(value)) ?? part.options.other!;
      out += render(src, chosen, values, locale, options, count);
      continue;
    }
    const n = Number(value);
    let chosen = option(part.options, `=${n}`);
    if (!chosen) {
      const type = part.ordinal ? "ordinal" : "cardinal";
      const rules = cached(`p|${locale}|${type}`, () => new Intl.PluralRules(locale, { type }));
      chosen = option(part.options, rules.select(n - part.offset)) ?? part.options.other!;
    }
    out += render(src, chosen, values, locale, options, n - part.offset);
  }
  return out;
}

/**
 * `message` formatted in `locale` with `values`.
 *
 * Throws a SyntaxError when the message is not ICU; a value not given is
 * shown as the argument was written (`{name}`), so a gap is visible, not
 * "undefined".
 */
export function format(
  message: string,
  values: FormatValues = {},
  locale = "en",
  options: FormatOptions = {},
): string {
  let parts = cache.get(message);
  if (!parts) cache.set(message, (parts = parseMessage(message)));
  return render(message, parts, values, locale, options);
}

/** A flat table (`{ "English text": "Übersetzung" }`) or a nested one (`a.b.c`). */
export type FormatTable = { [key: string]: string | FormatTable };

export interface FormatterOptions extends FormatOptions {
  locale: string;
  /** Messages by key. A key with no message is formatted as it is: English as the key works. */
  messages?: FormatTable;
  /** A message that is not ICU. Default: none; the message is shown unformatted. */
  onError?: (error: Error, key: string) => void;
}

/**
 * `t(key, values)` for a page: looks `key` up in `messages`, falls back to
 * the key itself, and never throws (a broken message is shown as written and
 * reported to `onError`).
 */
export function createFormatter(
  options: FormatterOptions,
): (key: string, values?: FormatValues) => string {
  const { locale, messages = {}, onError, ...rest } = options;
  const lookup = (key: string): string | undefined => {
    const flat = messages[key];
    if (typeof flat === "string") return flat;
    let node: string | FormatTable | undefined = messages;
    for (const step of key.split(".")) {
      node = typeof node === "object" ? node[step] : undefined;
    }
    return typeof node === "string" ? node : undefined;
  };
  return (key, values = {}) => {
    const message = lookup(key) ?? key;
    try {
      return format(message, values, locale, rest);
    } catch (error) {
      onError?.(error as Error, key);
      return message;
    }
  };
}
