/**
 * The credits file, written from the catalogue.
 *
 * Hand-kept credits drift from the files beside them: a track is added to the
 * player and not to the credits, a licence is corrected in one and not the
 * other. Generated, they cannot. One block per file, in catalogue order:
 *
 *   satie-gnossienne-1.mp3
 *     Erik Satie, Gnossienne No. 1
 *     Performed by La Pianista, 2010
 *     Licence: CC BY-SA 3.0
 *     https://creativecommons.org/licenses/by-sa/3.0/
 *     Source: https://commons.wikimedia.org/wiki/File:Satie_-_Gnossienne_1.ogg
 *
 * A track's `notes` are printed after the source. A note that starts with
 * "Performed", "Played", "Sung" or "Licence:" takes the place of the generated line of that
 * kind instead, so a credit worded by hand on the day the licence was read
 * survives the move. A note may run over several lines.
 */
import { licenceUrl, parseLicence } from "./licence.js";
import type { Catalogue, Track } from "./catalogue.js";

export type CreditsOptions = {
  /** First line. Default "Music on this site". */
  heading?: string;
  /** Paragraph under the heading; `{n}` becomes the number of recordings. */
  intro?: string;
  /** File name for a track. Default `${id}.mp3`. */
  file?: (t: Track) => string;
};

/** Wrap prose at 84 columns (the width of the blocks below). */
function wrap(text: string, width = 84): string {
  return text
    .split(/\n{2,}/)
    .map((para) => {
      const out: string[] = [];
      let line = "";
      for (const word of para.replace(/\s+/g, " ").trim().split(" ")) {
        if (line && (line + " " + word).length > width) {
          out.push(line);
          line = word;
        } else line = line ? `${line} ${word}` : word;
      }
      if (line) out.push(line);
      return out.join("\n");
    })
    .join("\n\n");
}

/** The credit block for one track. */
export function creditBlock(t: Track, file = `${t.id}.mp3`): string {
  const notes = t.notes ?? [];
  const performed = notes.find((n) => /^(Performed|Played|Sung)\b/.test(n));
  const licence = notes.find((n) => n.startsWith("Licence:"));
  const p = parseLicence(t.licence.id);
  const lines = [file, `${t.composer}, ${t.work ?? t.title}`];
  if (performed) lines.push(performed);
  else if (t.performer)
    lines.push(`Performed by ${t.performer}${t.recorded ? `, ${t.recorded}` : ""}`);
  lines.push(licence ?? `Licence: ${p.label}${t.licence.basis ? ` (${t.licence.basis})` : ""}`);
  const url = licenceUrl(t.licence);
  if (url && !licence?.includes(url)) lines.push(url);
  if (t.licence.attribution) lines.push(`Attribution: ${t.licence.attribution}`);
  lines.push(`Source: ${t.source}`);
  for (const n of notes) if (n !== performed && n !== licence) lines.push(n);
  // a note may run over several lines; every line is indented like the rest
  return lines
    .map((l, i) =>
      i === 0
        ? l
        : l
            .split("\n")
            .map((x) => `  ${x}`)
            .join("\n"),
    )
    .join("\n");
}

/** The whole credits file. */
export function creditsText(cat: Catalogue, o: CreditsOptions = {}): string {
  const heading = o.heading ?? "Music on this site";
  const n = cat.tracks.length;
  const parts = [`${heading}\n${"=".repeat(heading.length)}`];
  if (o.intro) parts.push(wrap(o.intro.replaceAll("{n}", String(n))));
  if (cat.processing) parts.push(wrap(cat.processing));
  const sa = cat.tracks.filter((t) => parseLicence(t.licence.id).family === "by-sa").length;
  if (sa)
    parts.push(
      wrap(
        `The ${sa === 1 ? "one CC BY-SA recording is" : `${sa} CC BY-SA recordings are`} distributed here under ${sa === 1 ? "its own licence" : "their own licences"}; re-encoding does not change that.`,
      ),
    );
  for (const t of cat.tracks) parts.push(creditBlock(t, o.file ? o.file(t) : undefined));
  return parts.join("\n\n") + "\n";
}
