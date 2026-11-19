/**
 * Where a picture or a chart would help a reader, read from the text alone.
 * An article that works with numbers gets a chart proposed beside the
 * paragraph that carries them; one that does not gets an illustration. This is
 * the cheap, local first answer; a model may refine it, never replace the rule
 * that a chart draws only numbers the writer wrote.
 */

import { numbersInText } from "./chart.js";

export interface MediaParagraph {
  /** Index among the article's prose paragraphs (fences and images skipped). */
  readonly index: number;
  /** Offset in the body just after the paragraph: where a block would go. */
  readonly end: number;
  readonly text: string;
  /** Numbers that are not years on their own (2024 in "in 2024" counts as a label). */
  readonly figures: number;
}

export type MediaHint =
  | { readonly kind: "chart"; readonly paragraph: MediaParagraph }
  | { readonly kind: "illustration"; readonly paragraph: MediaParagraph | null };

const YEAR = /^(1[89]|20)\d{2}$/;

/** The prose paragraphs of a Markdown body with their positions. */
export function proseParagraphs(body: string): MediaParagraph[] {
  const out: MediaParagraph[] = [];
  const re = /(```|~~~)[\s\S]*?\1|[^\n]+(?:\n(?!\s*\n)[^\n]+)*/g;
  let index = 0;
  for (const match of body.matchAll(re)) {
    const text = match[0];
    if (/^(```|~~~)/.test(text)) continue;
    const trimmed = text.trim();
    if (!trimmed || /^#{1,6}\s/.test(trimmed) || /^!\[[^\]]*\]\([^)]*\)$/.test(trimmed))
      continue;
    const tokens = trimmed.match(/[+-]?\d[\d'’,]*(?:\.\d+)?%?/g) ?? [];
    const figures = tokens.filter((t) => !YEAR.test(t)).length;
    out.push({
      index: index++,
      end: (match.index ?? 0) + text.length,
      text: trimmed,
      figures,
    });
  }
  return out;
}

/** Three figures in one paragraph is a comparison a reader would rather see. */
export const CHART_FIGURE_THRESHOLD = 3;

export function suggestMedia(body: string): MediaHint {
  const paragraphs = proseParagraphs(body);
  const data = paragraphs
    .filter((p) => p.figures >= CHART_FIGURE_THRESHOLD)
    .sort((a, b) => b.figures - a.figures)[0];
  if (data) return { kind: "chart", paragraph: data };
  // An illustration opens the piece best after its first paragraph.
  return { kind: "illustration", paragraph: paragraphs[0] ?? null };
}

/** Whether the text holds enough numbers for a chart at all. */
export function hasChartableNumbers(body: string): boolean {
  return (
    numbersInText(body).length >= CHART_FIGURE_THRESHOLD &&
    suggestMedia(body).kind === "chart"
  );
}
