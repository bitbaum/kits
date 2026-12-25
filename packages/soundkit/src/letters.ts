/**
 * Letters as people type them: small, without accents, "œ" and "ß" in two, and
 * one kind of apostrophe. Whatever compares words compares them so.
 */
export const folded = (s: string): string =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/ß/g, "ss")
    .replace(/œ/g, "oe")
    .replace(/æ/g, "ae")
    .replace(/ø/g, "o")
    .replace(/[’`´]/g, "'");
