"use client";

import { codeTokens, languageName } from "../code.js";
import { useClipboard } from "./hooks.js";
import { IconCheck, IconCopy } from "./icons.js";

export type CodeBlockLabels = { copyCode: string; copied: string; code: string };
export const DEFAULT_CODE_BLOCK_LABELS: CodeBlockLabels = {
  copyCode: "Copy code",
  copied: "Copied",
  code: "Code",
};

/**
 * Code in an answer: what language it is, one press to copy exactly the code,
 * and colours for what the eye looks for (`codeTokens`).
 */
export function CodeBlock({
  code,
  lang = "",
  labels: overrides,
}: {
  code: string;
  lang?: string;
  labels?: Partial<CodeBlockLabels>;
}) {
  const labels = { ...DEFAULT_CODE_BLOCK_LABELS, ...overrides };
  const { copied, copy } = useClipboard();
  const said = copied ? labels.copied : labels.copyCode;
  return (
    <figure className="ck-codeblock">
      <figcaption className="ck-codeblock-head">
        <span>{languageName(lang) || labels.code}</span>
        <button type="button" className="ck-codeblock-copy" onClick={() => copy(code)}>
          {copied ? <IconCheck /> : <IconCopy />}
          <span aria-live="polite">{said}</span>
        </button>
      </figcaption>
      {/* Long lines scroll: with a keyboard that takes a place to stand. */}
      <pre className="ck-pre" data-lang={lang || undefined} tabIndex={0}>
        <code>
          {codeTokens(code, languageId(lang)).map((t, i) =>
            t.kind === "text" ? (
              t.text
            ) : (
              <span key={i} className={`ck-tok-${t.kind}`}>
                {t.text}
              </span>
            ),
          )}
        </code>
      </pre>
    </figure>
  );
}

const languageId = (lang: string) => lang.trim().split(/[\s{:]/)[0] ?? "";
