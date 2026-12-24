"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { ChartBlock } from "../chart.js";

/**
 * The drawing an app injects into answers. chatkit stays dependency-free:
 * it validates the data and leaves the slot; the app fills it.
 *
 *   <ChatThread renderers={{ chart: (b) => <Chart {...b} /> }} … />
 *
 * A renderer that returns `null` hands the block back to chatkit's own
 * fallback (the caption and a table of the data), so an app can draw the
 * kinds it has a component for and leave the rest readable.
 */
export type RichRenderers = {
  chart?: (block: ChartBlock) => ReactNode;
  /**
   * A formula, in TeX. chatkit finds it (`$$ … $$`, `\\[ … \\]`, `\\( … \\)`) and
   * the app draws it, with KaTeX or whatever it has; without this, or when it
   * returns null, the TeX itself is shown.
   */
  math?: (tex: string, how: { display: boolean }) => ReactNode;
};

/** Set once at the screen (`ChatScreen renderers`), read by every answer in it. */
export const RichRenderersContext = createContext<RichRenderers | undefined>(undefined);

/** The renderers in force: the prop, over what the screen provided. */
export function useRichRenderers(own?: RichRenderers): RichRenderers | undefined {
  const inherited = useContext(RichRenderersContext);
  if (!own) return inherited;
  if (!inherited) return own;
  return { ...inherited, ...own };
}
