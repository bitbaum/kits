/**
 * A music catalogue as data.
 *
 * One JSON file a static page, a server and a desktop agent all read: every
 * track with what it is, who made it, under which licence, read on which page,
 * and the tags a listener narrows by. The vocabularies (moods, genres, regions,
 * eras) belong to the catalogue, not to this package — a reading site's "Rain"
 * is not a radio station's — but every tag a track carries must be one the
 * catalogue declares, so a filter can never offer a word no track has, and a
 * typo cannot hide a track from every filter.
 */
import { hostable, type Licence } from "./licence.js";
import { parseKey } from "./keys.js";
import type { Sound } from "./sound.js";

export type Track = {
  /** Stable, URL-safe: the file stem ("satie-gymnopedie-1"). Saved positions and likes refer to it. */
  id: string;
  /** The short name a player shows ("Goldberg Variations: Aria"). */
  title: string;
  /** The full name of the work, for the credits, when the title is a short form ("Goldberg Variations BWV 988: Aria"). */
  work?: string;
  /** Composer, or the tradition for traditional music ("Traditional (Japanese), Kinko school"). */
  composer: string;
  /** Who plays it; omit when the composer performs. */
  performer?: string;
  licence: Licence;
  /** The page on which the licence was read. */
  source: string;
  /** When the licence was read on that page, YYYY-MM-DD. */
  checked?: string;
  /** Length of the file as hosted. */
  seconds: number;
  /** One of the catalogue's moods. */
  mood: string;
  /**
   * What it does to a listener ("Passionate", "Psychedelic"): any of the
   * catalogue's vibes. A mood says when a piece fits; a vibe says what it is like.
   */
  vibes?: string[];
  /** One or more of the catalogue's genres. */
  genres: string[];
  /** One of the catalogue's regions: where the music comes from, not where it was recorded. Leave out when no page says: a guess would be read as a fact. */
  region?: string;
  /** One of the catalogue's eras: when the music was made. */
  era: string;
  /** Lower-case instrument names ("shakuhachi", "piano", "string quartet", "choir"). */
  instruments?: string[];
  /** Is anyone singing? Lets a listener ask for instrumental music only. Leave out when unsure: then it is not offered as instrumental. */
  vocals?: boolean;
  /** The key it mostly sounds in, sharps or flats ("C# minor", "Eb major"): what a mix blends by. Leave out when unsure. */
  key?: string;
  /** What it measures like, when `withSound` has joined the measurements. */
  sound?: Sound;
  /** Year of the recording, when known. */
  recorded?: number;
  /** Measured on the hosted file (EBU R128). Absent means "not normalised". */
  loudness?: { lufs: number; truePeak: number };
  /** Anything else a credit must say, one line per entry (an album, an edit made). */
  notes?: string[];
};

export type Catalogue = {
  moods: string[];
  /** Optional: a catalogue without vibes offers no vibe filter. */
  vibes?: string[];
  genres: string[];
  regions: string[];
  eras: string[];
  tracks: Track[];
  /** How every hosted file was prepared (encoding, loudness target, fades), for the credits. */
  processing?: string;
};

export type Problem = { id: string; field: string; message: string };

/** The regions a catalogue may declare when it has no reason to choose its own. */
export const REGIONS = [
  "Europe",
  "Eastern Europe",
  "Caucasus",
  "Middle East",
  "North Africa",
  "Sub-Saharan Africa",
  "Central Asia",
  "South Asia",
  "East Asia",
  "Southeast Asia",
  "North America",
  "Latin America",
  "Caribbean",
  "Oceania",
  "Anywhere",
] as const;

/**
 * Vibes shared by every kind of art: the same ten words fit a madrigal, a novel
 * and a film, so one choice can cross from one shelf to the next. A catalogue
 * may declare its own instead.
 */
export const VIBES = [
  "Passionate",
  "Psychedelic",
  "Dreamlike",
  "Melancholic",
  "Tender",
  "Serene",
  "Sacred",
  "Vast",
  "Dark",
  "Playful",
] as const;

/** Eras by when the music was made. Traditional music is "Traditional"; electronic and ambient is "Contemporary". */
export const ERAS = [
  "Medieval",
  "Renaissance",
  "Baroque",
  "Classical",
  "Romantic",
  "Modern",
  "Contemporary",
  "Traditional",
] as const;

const ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Everything wrong with a catalogue, or `[]`. Checks: ids unique and URL-safe;
 * required text present; a positive length; every tag declared; the source an
 * https page; the licence hostable (see `hostable`).
 */
export function checkCatalogue(cat: Catalogue): Problem[] {
  const out: Problem[] = [];
  const seen = new Set<string>();
  const vocab = {
    mood: new Set(cat.moods),
    vibes: new Set(cat.vibes ?? []),
    genres: new Set(cat.genres),
    region: new Set(cat.regions),
    era: new Set(cat.eras),
  };
  for (const [name, list] of Object.entries({
    moods: cat.moods,
    genres: cat.genres,
    regions: cat.regions,
    eras: cat.eras,
    ...(cat.vibes ? { vibes: cat.vibes } : {}),
  })) {
    if (!Array.isArray(list) || list.length === 0)
      out.push({ id: "(catalogue)", field: name, message: "declare at least one" });
    else if (new Set(list).size !== list.length)
      out.push({ id: "(catalogue)", field: name, message: "declared twice" });
  }
  cat.tracks.forEach((t, i) => {
    const id = t.id || `#${i}`;
    const bad = (field: string, message: string) => out.push({ id, field, message });
    if (!ID.test(t.id ?? "")) bad("id", "lower-case words joined by hyphens");
    if (seen.has(t.id)) bad("id", "used by another track");
    seen.add(t.id);
    for (const f of ["title", "composer", "source"] as const) if (!t[f]?.trim()) bad(f, "required");
    if (t.source && !/^https:\/\//.test(t.source))
      bad("source", "the page the licence was read on, https");
    if (!(Number.isFinite(t.seconds) && t.seconds > 0)) bad("seconds", "a positive length");
    if (t.checked !== undefined && !DATE.test(t.checked)) bad("checked", "YYYY-MM-DD");
    if (t.vocals !== undefined && typeof t.vocals !== "boolean")
      bad("vocals", "true, false, or left out when unsure");
    if (!vocab.mood.has(t.mood)) bad("mood", `"${t.mood}" is not one of the catalogue's moods`);
    if (t.region !== undefined && !vocab.region.has(t.region))
      bad("region", `"${t.region}" is not one of the catalogue's regions`);
    if (!vocab.era.has(t.era)) bad("era", `"${t.era}" is not one of the catalogue's eras`);
    for (const v of t.vibes ?? [])
      if (!vocab.vibes.has(v)) bad("vibes", `"${v}" is not one of the catalogue's vibes`);
    if (t.key !== undefined && !parseKey(t.key))
      bad("key", `"${t.key}" is not a key ("C# minor", "Eb major")`);
    if (!Array.isArray(t.genres) || t.genres.length === 0) bad("genres", "at least one");
    else
      for (const g of t.genres)
        if (!vocab.genres.has(g)) bad("genres", `"${g}" is not one of the catalogue's genres`);
    if (!t.licence?.id) bad("licence", "required");
    else {
      const h = hostable(t.licence);
      if (!h.ok) bad("licence", h.reason);
    }
  });
  return out;
}

/** The catalogue, or an error listing every problem at once (a build step should fail on it). */
export function defineCatalogue(cat: Catalogue): Catalogue {
  const problems = checkCatalogue(cat);
  if (problems.length)
    throw new Error(
      `soundkit: ${problems.length} problem(s) in the catalogue:\n` +
        problems.map((p) => `  ${p.id} ${p.field}: ${p.message}`).join("\n"),
    );
  return cat;
}

/** A track by id, or undefined. */
export function trackById(cat: Catalogue, id: string): Track | undefined {
  return cat.tracks.find((t) => t.id === id);
}

/** Who to name beside a title: the performer, else the composer. */
export function byline(t: Track): string {
  return t.performer || t.composer;
}
