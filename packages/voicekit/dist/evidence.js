/** The guard against invented values: a quote has to be in the transcript. */
const MAX_TEXT = 20_000;
const MAX_QUOTE = 500;
function flat(text) {
    return text.normalize("NFC").toLowerCase().replace(/\s+/g, " ").trim();
}
/** Edits allowed: 2, but fewer for a short quote, where 2 would match anything. */
function tolerance(length) {
    if (length < 5)
        return 0;
    return length < 10 ? 1 : 2;
}
/** Whether `quote` occurs in `transcript`, ignoring case and spacing, within a few typos. */
export function quoteOccurs(quote, transcript) {
    const q = flat(quote);
    const t = flat(transcript).slice(0, MAX_TEXT);
    if (q.length < 2 || q.length > MAX_QUOTE)
        return false;
    if (t.includes(q))
        return true;
    const allowed = tolerance(q.length);
    if (!allowed)
        return false;
    // Sellers: edit distance of q against any substring of t.
    const column = Array.from({ length: q.length + 1 }, (_, i) => i);
    for (const char of t) {
        let diagonal = column[0];
        column[0] = 0;
        for (let i = 1; i <= q.length; i += 1) {
            const above = column[i];
            column[i] = Math.min(above + 1, column[i - 1] + 1, diagonal + (q[i - 1] === char ? 0 : 1));
            diagonal = above;
        }
        if (column[q.length] <= allowed)
            return true;
    }
    return false;
}
/** Whether a name or place shares at least one word with its own quote. */
export function valueBackedBy(value, quote) {
    const q = flat(quote);
    const tokens = flat(value).match(/[\p{L}\p{N}]+/gu) ?? [];
    const long = tokens.filter((t) => t.length >= 3);
    return (long.length ? long : tokens).some((t) => q.includes(t));
}
//# sourceMappingURL=evidence.js.map