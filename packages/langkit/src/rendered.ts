export interface RenderedText {
  text: string;
  /** Closest declared language, including the document language. */
  lang: string;
  exception?: string;
}

export interface RenderedLanguageOptions {
  locale: string;
  /** Explicitly accepted page-language variants, such as de on a gsw site. */
  equivalents?: readonly string[];
  /** Approved IDs, with the exact foreign language and a reviewable reason. */
  exceptions?: Readonly<Record<string, { lang: string; reason: string }>>;
  /** Other-language snapshots of the same route and UI state. */
  sources?: readonly { locale: string; fragments: readonly RenderedText[] }[];
}

export interface RenderedLanguageFinding extends RenderedText {
  kind: "foreign-lang" | "unexpected-script" | "likely-english" | "same-as-source";
}

/** Runs in a browser, including when serialized by Playwright's page.evaluate. */
export function collectRenderedText(): RenderedText[] {
  const result: RenderedText[] = [];
  const groups = new Map<Element, Map<Element | null, RenderedText>>();
  const visibility = new Map<Element, boolean>();
  const ignored = "script, style, noscript, template, nextjs-portal";
  const blocks = "p, li, dt, dd, th, td, h1, h2, h3, h4, h5, h6, a, button, label, summary";

  function visible(element: Element): boolean {
    const cached = visibility.get(element);
    if (cached !== undefined) return cached;
    const layout = element.closest("[hidden], details:not([open])");
    const inClosedDetails =
      layout?.matches("details") && !layout.querySelector(":scope > summary")?.contains(element);
    const style = getComputedStyle(element);
    const shown =
      !element.closest(`[hidden], ${ignored}`) &&
      !inClosedDetails &&
      style.visibility === "visible" &&
      (element.getClientRects().length > 0 || style.display === "contents");
    visibility.set(element, shown);
    return shown;
  }

  function entry(element: Element, text: string): RenderedText {
    const exception = element
      .closest("[data-langkit-exception]")
      ?.getAttribute("data-langkit-exception");
    const lang = element.closest("[lang]")?.getAttribute("lang") ?? "";
    return { text, lang, ...(exception ? { exception } : {}) };
  }

  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const element = node.parentElement;
    if (!element || !node.textContent?.trim() || !visible(element)) continue;
    const block = element.closest(blocks) ?? element;
    const boundary = element.closest("[lang], [data-langkit-exception]");
    let fragments = groups.get(block);
    if (!fragments) {
      fragments = new Map();
      groups.set(block, fragments);
    }
    const existing = fragments.get(boundary);
    if (existing) {
      existing.text += ` ${node.textContent.trim()}`;
    } else {
      const fragment = entry(element, node.textContent.trim());
      fragments.set(boundary, fragment);
      result.push(fragment);
    }
  }

  document.body.querySelectorAll("[aria-label], [placeholder], img[alt]").forEach((element) => {
    if (!visible(element)) return;
    for (const attribute of ["aria-label", "placeholder", "alt"]) {
      const text = element.getAttribute(attribute)?.trim();
      if (text) result.push(entry(element, text));
    }
  });

  return result;
}

const englishWords = new Set([
  "the",
  "and",
  "which",
  "with",
  "from",
  "that",
  "this",
  "their",
  "there",
  "would",
  "should",
  "about",
  "because",
  "through",
  "between",
]);
const normalizedText = (text: string) => text.normalize("NFC").replace(/\s+/gu, " ").trim();
const primary = (tag: string) => tag.trim().toLowerCase().split("-")[0];

/** Explicit mismatches plus conservative heuristics for undeclared leaks. */
export function findRenderedLanguageLeaks(
  fragments: readonly RenderedText[],
  options: RenderedLanguageOptions,
): RenderedLanguageFinding[] {
  const locale = primary(options.locale);
  const expected = new Set([locale, ...(options.equivalents ?? []).map(primary)]);
  const sourceText = new Set<string>();
  for (const source of options.sources ?? []) {
    const sourceLocale = primary(source.locale);
    if (expected.has(sourceLocale)) continue;
    for (const fragment of source.fragments) {
      if (primary(fragment.lang) === sourceLocale) sourceText.add(normalizedText(fragment.text));
    }
  }
  const findings: RenderedLanguageFinding[] = [];
  for (const fragment of fragments) {
    const lang = primary(fragment.lang);
    const exception =
      fragment.exception && Object.hasOwn(options.exceptions ?? {}, fragment.exception)
        ? options.exceptions?.[fragment.exception]
        : undefined;
    if (
      exception &&
      exception.reason.trim() &&
      exception.lang.toLowerCase() === fragment.lang.toLowerCase() &&
      lang &&
      !expected.has(lang)
    )
      continue;

    const words = fragment.text.toLowerCase().match(/\p{L}+/gu) ?? [];
    const english = new Set(words.filter((word) => englishWords.has(word))).size;
    const latin = words.filter((word) => /^\p{Script=Latin}+$/u.test(word)).length;
    const kind =
      lang && !expected.has(lang)
        ? "foreign-lang"
        : !expected.has("en") && english >= 2
          ? "likely-english"
          : words.length >= 6 && sourceText.has(normalizedText(fragment.text))
            ? "same-as-source"
            : locale === "ru" && latin >= 5 && latin === words.length
              ? "unexpected-script"
              : undefined;
    if (kind) findings.push({ ...fragment, kind });
  }
  return findings;
}
