# PRD: an article composer anyone can use to write a great article

**Status:** proposed, 2026-12-15. **Owner of the experience:** `@bitbaum/writingkit`
(fleet rule: the experience belongs to the package, products only pass transports).
**Style it must be able to produce:** loki `docs/thoughts-style-guide.md`.

## Problem

Our best articles (for example "The Computer Is the Bottleneck") exist only because
an agent wrote Markdown and changed code. A person writing in OrangeCat, Heidi's
blog or any product cannot make that article: Markdown is not how people write, and
the composer lacks parts the style guide requires.

## What exists today (checked in `rich-blocks.ts` and the README)

- Block types: paragraph, headings, quotes, pull quote, bullets, numbered, key
  numbers, chart, "Under the hood", divider, image.
- Microphone, writing help, photo search, a preview, a draft that survives sign-in.
- OrangeCat has an AI image route (`/api/ai/images/generate`), user's own key only.
  The composer does not call it.

## What is missing

1. **"In simple terms" next to "Under the hood".** Two closed layers, chosen from the
   insert menu, with a one-line hint of what goes in each.
2. **Tables** as a block, edited as a grid, not as pipes.
3. **Diagrams** as a block: describe or edit boxes and arrows, see the drawing.
4. **Generate here.** At the caret: "make a picture of a cat" / "chart these numbers" /
   "draw how this works". The result appears in place, can be dragged, resized,
   regenerated, or replaced by an upload. Pictures from the author's own key or the
   product's free chain; never silently paid.
5. **Start from a brief.** At the top: what is the article for, who reads it, how
   long. The composer writes a first draft in the style guide's shape, with every
   closed section and visual already placed, to edit rather than to start from nothing.
6. **Style check before publish:** every term explained, each claim with a source or
   marked unchecked, at least one visual, no "I did, we did" diary voice, a glossary
   when terms pile up. Shows what is missing, never blocks silently.
7. **No Markdown anywhere** for the writer. Markdown stays the stored format.
8. **Findability** (see below).

## Findability (SEO and language models)

Every published article, in every product: one canonical URL, title and summary in
the page head, `Article` structured data (author, dates), listed in the sitemap and
the feed, headings in order, alt text on every picture, tables as real tables (they
are quoted by answer engines), closed sections present in the HTML so crawlers read
them, and a `/llms.txt` listing the articles. Charts and diagrams also carry a text
equivalent. Loki's Thoughts page has metadata and a sitemap; structured data and
`llms.txt` were not found there and must be added.

## Storage

Studio posts stay text files in the repository (reviewable, versioned). Articles
written by people in a product are stored by that product; both render through the
same parser so the layers, tables, diagrams and charts look the same.

## Done means

A person with no technical knowledge writes, by voice and clicks, an article with a
closed plain section, a closed technical section, a table, a generated picture and a
chart, on a phone, and publishes it. Checked in a real browser at 390px, by recording
it, and repeated until nothing needs help. Dogfood: the next studio article is written
this way, not through code.

## Order

1. Layers and tables (small, unlocks the style guide). 2. Generate-here for pictures
and charts. 3. Brief to first draft. 4. Style check. 5. Findability in `bip-kit`
so every blog gets it once. Each step ships behind a browser test.
