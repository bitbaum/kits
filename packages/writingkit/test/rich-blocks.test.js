import test from "node:test";
import assert from "node:assert/strict";
import {
  inlineMarkdownToHtml,
  markdownToRichBlocks,
  richBlocksToMarkdown,
} from "../dist/index.js";

test("rich-blocks round-trips all bip-kit block types losslessly", () => {
  const source = [
    "Intro with **bold**, *italic* and a [link](https://orangecat.ch).",
    "## Section",
    "### Subsection",
    "> A quoted line.",
    ">> One memorable line.\n>> — Cato",
    "- First\n- Second",
    "1. Step one\n2. Step two",
    '![Monaco](https://solon.orangecat.ch/photo.jpg "Monaco from La Turbie")',
    "```stats\n$288k | GDP per head\n2.08 km² | Land area\n```",
    "```chart\nkind: ranking\ntitle: Demo\nA,10\nB,20\n```",
    "```deep Under the hood: mechanics\nDetails here.\n```",
    "---",
    "| Place | Value |\n| --- | --- |\n| Monaco | 288 |",
  ].join("\n\n");

  const blocks = markdownToRichBlocks(source);
  assert.deepEqual(
    blocks.map((b) => b.type),
    [
      "paragraph",
      "h2",
      "h3",
      "blockquote",
      "pullquote",
      "ul",
      "ol",
      "image",
      "stats",
      "chart",
      "deep",
      "hr",
      "raw",
    ],
  );
  assert.equal(richBlocksToMarkdown(blocks), source);
});

test("inlineMarkdownToHtml escapes HTML and strips unsafe protocols", () => {
  const html = inlineMarkdownToHtml(
    "Hello <script>x</script> [bad](javascript:alert(1)) [ok](https://orangecat.ch)",
  );
  assert.ok(!html.includes("<script>"));
  assert.ok(html.includes("&lt;script&gt;"));
  assert.ok(!html.includes("javascript:"));
  assert.ok(html.includes('<a href="https://orangecat.ch">ok</a>'));
});
