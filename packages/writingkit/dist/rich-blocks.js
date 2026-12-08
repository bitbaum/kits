/**
 * Lossless Markdown <-> visual block model shared across every product using
 * `@bitbaum/writingkit` (OrangeCat, BiasLens, Solon).
 *
 * Stored articles stay plain `bip-kit` Markdown (SSOT). Normal writers edit
 * visual blocks — paragraphs, headings, quotes, pull quotes, lists, photos,
 * stat strips, charts, and collapsible "Under the hood" folds — and serialize
 * back cleanly. Anything more exotic (tables, mermaid, math, code) rides in a
 * `raw` block so round-tripping never drops a single character.
 */
let nextBlockSeq = 1;
export function makeBlockId() {
    nextBlockSeq += 1;
    return `blk_${nextBlockSeq}`;
}
export const DEFAULT_RICH_CHART_SPEC = [
    "kind: ranking",
    "title: Comparison",
    "unit: %",
    "source: Add your source",
    "Item,Value",
    "First,72",
    "Second,48",
    "Third,29",
].join("\n");
export const INSERT_BLOCK_OPTIONS = [
    ["h2", "Heading"],
    ["h3", "Subheading"],
    ["blockquote", "Quote"],
    ["pullquote", "Pull quote"],
    ["ul", "Bullets"],
    ["ol", "Numbered"],
    ["stats", "Key numbers"],
    ["chart", "Live chart"],
    ["deep", "Under the hood"],
    ["hr", "Divider"],
];
export function createEmptyParagraph(text = "") {
    return { id: makeBlockId(), type: "paragraph", text };
}
export function createRichBlock(kind) {
    switch (kind) {
        case "paragraph":
            return createEmptyParagraph();
        case "h2":
            return { id: makeBlockId(), type: "h2", text: "" };
        case "h3":
            return { id: makeBlockId(), type: "h3", text: "" };
        case "blockquote":
            return { id: makeBlockId(), type: "blockquote", text: "" };
        case "pullquote":
            return { id: makeBlockId(), type: "pullquote", text: "" };
        case "ul":
            return { id: makeBlockId(), type: "ul", items: [""] };
        case "ol":
            return { id: makeBlockId(), type: "ol", items: [""] };
        case "stats":
            return {
                id: makeBlockId(),
                type: "stats",
                items: [
                    { value: "", label: "" },
                    { value: "", label: "" },
                ],
            };
        case "chart":
            return { id: makeBlockId(), type: "chart", source: DEFAULT_RICH_CHART_SPEC };
        case "deep":
            return { id: makeBlockId(), type: "deep", title: "Under the hood: ", body: "" };
        case "hr":
            return { id: makeBlockId(), type: "hr" };
    }
}
const IMAGE_LINE_RE = /^!\[([^\]]*)\]\(\s*(\S+?)(?:\s+"([^"]*)")?\s*\)$/;
const HR_LINE_RE = /^(?:-{3,}|\*{3,}|_{3,})$/;
function isSpecialStart(line, next) {
    return (line.startsWith("## ") ||
        line.startsWith("### ") ||
        line.startsWith("#### ") ||
        HR_LINE_RE.test(line.trim()) ||
        line.startsWith("- ") ||
        line.startsWith("* ") ||
        /^\d+\.\s+/.test(line) ||
        line.startsWith("> ") ||
        line.startsWith(">> ") ||
        line.startsWith("```") ||
        line.startsWith("~~~") ||
        IMAGE_LINE_RE.test(line.trim()) ||
        (/^\|.+\|$/.test(line.trim()) && next !== undefined && /^\|[\s:|-]+\|$/.test(next.trim())));
}
/** Parse bip-kit Markdown into editable visual blocks. */
export function markdownToRichBlocks(markdown) {
    const normalized = markdown.replace(/\r\n/g, "\n");
    if (!normalized.trim()) {
        return [createEmptyParagraph()];
    }
    const lines = normalized.split("\n");
    const blocks = [];
    let i = 0;
    while (i < lines.length) {
        const line = lines[i];
        if (!line.trim()) {
            i += 1;
            continue;
        }
        if (line.startsWith("## ")) {
            blocks.push({ id: makeBlockId(), type: "h2", text: line.slice(3).trim() });
            i += 1;
            continue;
        }
        if (line.startsWith("### ")) {
            blocks.push({ id: makeBlockId(), type: "h3", text: line.slice(4).trim() });
            i += 1;
            continue;
        }
        if (HR_LINE_RE.test(line.trim())) {
            blocks.push({ id: makeBlockId(), type: "hr" });
            i += 1;
            continue;
        }
        const imgMatch = line.trim().match(IMAGE_LINE_RE);
        if (imgMatch) {
            blocks.push({
                id: makeBlockId(),
                type: "image",
                alt: imgMatch[1] ?? "",
                src: imgMatch[2] ?? "",
                caption: imgMatch[3] || undefined,
            });
            i += 1;
            continue;
        }
        if (line.startsWith("```") || line.startsWith("~~~")) {
            const fence = line.slice(0, 3);
            const info = line.slice(3).trim();
            const bodyLines = [];
            i += 1;
            while (i < lines.length && !lines[i].startsWith(fence)) {
                bodyLines.push(lines[i]);
                i += 1;
            }
            if (i < lines.length) {
                i += 1;
            }
            const code = bodyLines.join("\n");
            const lang = info.split(/\s+/)[0];
            if (lang === "chart") {
                blocks.push({ id: makeBlockId(), type: "chart", source: code });
            }
            else if (lang === "deep") {
                const title = info.slice(4).trim() || "Under the hood";
                blocks.push({ id: makeBlockId(), type: "deep", title, body: code });
            }
            else if (lang === "stats") {
                const items = code
                    .split("\n")
                    .map((l) => l.trim())
                    .filter(Boolean)
                    .map((l) => {
                    const idx = l.indexOf("|");
                    return idx <= 0
                        ? { value: l, label: "" }
                        : { value: l.slice(0, idx).trim(), label: l.slice(idx + 1).trim() };
                });
                blocks.push({
                    id: makeBlockId(),
                    type: "stats",
                    items: items.length > 0 ? items : [{ value: "", label: "" }],
                });
            }
            else {
                blocks.push({
                    id: makeBlockId(),
                    type: "raw",
                    markdown: `${fence}${info}\n${code}\n${fence}`,
                });
            }
            continue;
        }
        if (/^\|.+\|$/.test(line.trim()) &&
            i + 1 < lines.length &&
            /^\|[\s:|-]+\|$/.test(lines[i + 1].trim())) {
            const tableLines = [];
            while (i < lines.length && /^\|.+\|$/.test(lines[i].trim())) {
                tableLines.push(lines[i]);
                i += 1;
            }
            blocks.push({ id: makeBlockId(), type: "raw", markdown: tableLines.join("\n") });
            continue;
        }
        if (line.startsWith(">> ")) {
            const quoteLines = [];
            while (i < lines.length && lines[i].startsWith(">> ")) {
                quoteLines.push(lines[i].replace(/^>>\s+/, "").trim());
                i += 1;
            }
            let cite;
            if (quoteLines.length > 1) {
                const m = quoteLines[quoteLines.length - 1].match(/^(?:—|–|--)\s*(.+)$/);
                if (m) {
                    cite = m[1].trim();
                    quoteLines.pop();
                }
            }
            blocks.push({ id: makeBlockId(), type: "pullquote", text: quoteLines.join(" "), cite });
            continue;
        }
        if (line.startsWith("> ")) {
            const quoteLines = [];
            while (i < lines.length && (lines[i].startsWith("> ") || lines[i].trim() === ">")) {
                quoteLines.push(lines[i].trim() === ">" ? "" : lines[i].replace(/^>\s/, ""));
                i += 1;
            }
            const first = quoteLines[0]?.trim() ?? "";
            if (/^\[!\w+\]/.test(first)) {
                blocks.push({
                    id: makeBlockId(),
                    type: "raw",
                    markdown: quoteLines.map((l) => (l ? `> ${l}` : ">")).join("\n"),
                });
            }
            else {
                blocks.push({
                    id: makeBlockId(),
                    type: "blockquote",
                    text: quoteLines.filter(Boolean).join("\n"),
                });
            }
            continue;
        }
        if (line.startsWith("- ") || line.startsWith("* ")) {
            const items = [];
            while (i < lines.length && (lines[i].startsWith("- ") || lines[i].startsWith("* "))) {
                items.push(lines[i].slice(2).trim());
                i += 1;
            }
            blocks.push({ id: makeBlockId(), type: "ul", items });
            continue;
        }
        if (/^\d+\.\s+/.test(line)) {
            const items = [];
            while (i < lines.length && /^\d+\.\s+/.test(lines[i])) {
                items.push(lines[i].replace(/^\d+\.\s+/, "").trim());
                i += 1;
            }
            blocks.push({ id: makeBlockId(), type: "ol", items });
            continue;
        }
        const paraLines = [];
        while (i < lines.length && lines[i].trim() && !isSpecialStart(lines[i], lines[i + 1])) {
            paraLines.push(lines[i].trim());
            i += 1;
        }
        if (paraLines.length === 0) {
            paraLines.push(lines[i].trim());
            i += 1;
        }
        blocks.push({ id: makeBlockId(), type: "paragraph", text: paraLines.join(" ") });
    }
    return blocks.length > 0 ? blocks : [createEmptyParagraph()];
}
/** Serialize visual blocks back into canonical bip-kit Markdown. */
export function richBlocksToMarkdown(blocks) {
    const parts = [];
    for (const b of blocks) {
        switch (b.type) {
            case "paragraph":
                if (b.text.trim())
                    parts.push(b.text.trim());
                break;
            case "h2":
                if (b.text.trim())
                    parts.push(`## ${b.text.trim()}`);
                break;
            case "h3":
                if (b.text.trim())
                    parts.push(`### ${b.text.trim()}`);
                break;
            case "blockquote": {
                const lines = b.text
                    .split("\n")
                    .map((l) => l.trim())
                    .filter(Boolean);
                if (lines.length > 0)
                    parts.push(lines.map((l) => `> ${l}`).join("\n"));
                break;
            }
            case "pullquote":
                if (b.text.trim()) {
                    parts.push(b.cite?.trim() ? `>> ${b.text.trim()}\n>> — ${b.cite.trim()}` : `>> ${b.text.trim()}`);
                }
                break;
            case "ul": {
                const items = b.items.map((s) => s.trim()).filter(Boolean);
                if (items.length > 0)
                    parts.push(items.map((item) => `- ${item}`).join("\n"));
                break;
            }
            case "ol": {
                const items = b.items.map((s) => s.trim()).filter(Boolean);
                if (items.length > 0)
                    parts.push(items.map((item, idx) => `${idx + 1}. ${item}`).join("\n"));
                break;
            }
            case "image":
                if (b.src.trim()) {
                    const alt = b.alt.replace(/[[\]]/g, "").trim();
                    const cap = b.caption?.replace(/"/g, "'").trim();
                    parts.push(cap ? `![${alt}](${b.src.trim()} "${cap}")` : `![${alt}](${b.src.trim()})`);
                }
                break;
            case "stats": {
                const rows = b.items
                    .map((item) => ({ value: item.value.trim(), label: item.label.trim() }))
                    .filter((item) => item.value && item.label);
                if (rows.length > 0) {
                    parts.push(`\`\`\`stats\n${rows.map((r) => `${r.value} | ${r.label}`).join("\n")}\n\`\`\``);
                }
                break;
            }
            case "chart":
                if (b.source.trim())
                    parts.push(`\`\`\`chart\n${b.source.trim()}\n\`\`\``);
                break;
            case "deep":
                if (b.body.trim()) {
                    parts.push(`\`\`\`deep ${b.title.trim() || "Under the hood"}\n${b.body.trim()}\n\`\`\``);
                }
                break;
            case "hr":
                parts.push("---");
                break;
            case "raw":
                if (b.markdown.trim())
                    parts.push(b.markdown.trim());
                break;
        }
    }
    return parts.join("\n\n");
}
function escapeHtml(text) {
    return text
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}
function safeHref(url) {
    const trimmed = url.trim();
    return /^(https?:\/\/|\/(?!\/))/i.test(trimmed) ? trimmed : null;
}
/** Convert inline Markdown (`**bold**`, `*italic*`, `` `code` ``, `[label](url)`) to safe HTML. */
export function inlineMarkdownToHtml(md) {
    return escapeHtml(md)
        .replace(/`([^`]+)`/g, "<code>$1</code>")
        .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label, url) => {
        const safe = safeHref(url);
        return safe ? `<a href="${escapeHtml(safe)}">${label}</a>` : label;
    })
        .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
        .replace(/(^|[^*])\*([^*]+)\*(?!\*)/g, "$1<em>$2</em>");
}
