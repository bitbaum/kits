/**
 * An app's messages, typed from its default language, usable anywhere.
 *
 * The format is ICU MessageFormat and the engine is use-intl — the one under
 * next-intl, so a message reads and formats the same in a `[locale]` app that
 * uses next-intl's hooks and in a server component that calls
 * `messages.translator(locale)` with no provider and no client bundle.
 *
 * What this adds is what each app wrote for itself: a message a translation
 * has not reached falls back along the language's chain instead of showing a
 * key, and a regional variant is the base table respelled, not a second file.
 */
import {
  createFormatter,
  createTranslator,
  type IntlError,
  type NamespaceKeys,
  type NestedKeyOf,
} from "use-intl/core";
import type { Languages } from "./languages.js";
import { spellTree } from "./spelling.js";

export type MessageTree = { [key: string]: string | MessageTree };

type DeepPartial<T> = { [K in keyof T]?: T[K] extends object ? DeepPartial<T[K]> : T[K] };

/** `over` on top of `base`: a key `over` lacks keeps the sentence from `base`. */
export function withFallback<T extends MessageTree>(base: T, over: DeepPartial<T>): T {
  const out: MessageTree = { ...base };
  for (const [key, value] of Object.entries(over as MessageTree)) {
    const under = base[key];
    out[key] =
      value && typeof value === "object" && under && typeof under === "object"
        ? withFallback(under, value)
        : value;
  }
  return out as T;
}

export type Tables<L extends string, D extends L> = { [K in D]: MessageTree } & {
  [K in Exclude<L, D>]?: MessageTree;
};

export interface MessagesOptions<L extends string, D extends L, T extends Tables<L, D>> {
  languages: Languages<L, D>;
  /**
   * One table per language that is translated. The default language's is the
   * shape every key is typed from; a regional variant (`de-CH`) needs none.
   * Whether the others match it is `langkit check`'s job, not the compiler's:
   * a translation in progress must still build.
   */
  tables: T;
  /**
   * A rule applied to a language's finished table, beyond a variant's own:
   * `{ de: swissGerman }` for an app whose German is Swiss throughout.
   */
  spelling?: Partial<Record<L, (text: string) => string>>;
  /** Called for a missing message or a formatting error. Default: use-intl's (logs). */
  onError?: (error: IntlError) => void;
  /** For dates in messages and `formatter`. Default: the server's. */
  timeZone?: string;
}

export interface Messages<L extends string, M extends MessageTree> {
  /** The whole table for a language: fallbacks filled, spelling applied. */
  table(locale: L): M;
  /** `t('key', values)`, typed from the default language's table. */
  translator<const N extends NamespaceKeys<M, NestedKeyOf<M>> = never>(
    locale: L,
    namespace?: N,
  ): ReturnType<typeof createTranslator<M, N>>;
  /** Dates, numbers, lists and relative times in the language's conventions. */
  formatter(locale: L, options?: { now?: Date }): ReturnType<typeof createFormatter>;
}

export function createMessages<
  const L extends string,
  const D extends L,
  const T extends Tables<L, D>,
>(options: MessagesOptions<L, D, T>): Messages<L, T[D]> {
  type M = T[D];
  const { languages, spelling = {}, onError, timeZone } = options;
  const tables = options.tables as Record<string, MessageTree | undefined>;
  const built = new Map<L, M>();

  // A table nobody can reach is a mistake: a typo in a language code, or a
  // language taken off the list with its file left behind.
  const reachable = new Set(languages.locales.flatMap((l) => languages.fallbacks(l)));
  for (const code of Object.keys(tables)) {
    if (!reachable.has(code)) {
      throw new Error(
        `langkit: there is a table for "${code}", which is not one of the languages.`,
      );
    }
  }
  if (!tables[languages.defaultLocale]) {
    throw new Error(`langkit: no table for the default language "${languages.defaultLocale}".`);
  }

  const table = (locale: L): M => {
    const cached = built.get(locale);
    if (cached) return cached;
    // Least specific first, so each nearer language is laid over it.
    const chain = languages.fallbacks(locale).reverse();
    let merged = {} as MessageTree;
    for (const code of chain) {
      const own = tables[code];
      if (own) merged = withFallback(merged, own);
    }
    const variant = languages.info(locale).spell;
    if (variant) merged = spellTree(merged, variant);
    const extra = (spelling as Record<string, ((text: string) => string) | undefined>)[locale];
    if (extra) merged = spellTree(merged, extra);
    built.set(locale, merged as M);
    return merged as M;
  };

  return {
    table,
    translator: (locale, namespace) =>
      createTranslator({
        locale: languages.formatTag(locale),
        messages: table(locale),
        namespace,
        ...(onError ? { onError } : {}),
        ...(timeZone ? { timeZone } : {}),
      }) as never,
    formatter: (locale, { now } = {}) =>
      createFormatter({
        locale: languages.formatTag(locale),
        ...(onError ? { onError } : {}),
        ...(timeZone ? { timeZone } : {}),
        ...(now ? { now } : {}),
      }),
  };
}
