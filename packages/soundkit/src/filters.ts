/**
 * Narrowing a catalogue, through listkit's facets.
 *
 * A listener's "only Night, only from East Asia, no singing" is a list query
 * like any other, so it uses the fleet's one filter model: the empty
 * selection means "everything", several moods are a union, and the counts
 * beside each option are taken with that facet's own selection lifted.
 */
import { emptyQuery, facetCounts, matches, type ListSpec, type ListQuery } from "@bitbaum/listkit";
import type { Catalogue, Track } from "./catalogue.js";

/** Facet keys, stable: they are stored in a listener's preferences and may appear in a URL. */
export const FACETS = {
  mood: "mood",
  genre: "genre",
  region: "region",
  era: "era",
  instrumental: "instrumental",
} as const;

/** A selection: facet key → chosen values. `{}` is "everything". */
export type Selection = Partial<Record<(typeof FACETS)[keyof typeof FACETS], string[]>>;

/** The listkit spec for a catalogue: mood, genre, region and era (any of the chosen), and "instrumental only". */
export function musicSpec(cat: Catalogue): ListSpec<Track> {
  return {
    facets: [
      { key: FACETS.mood, kind: "many", value: (t) => t.mood, options: cat.moods },
      { key: FACETS.genre, kind: "many", value: (t) => t.genres, options: cat.genres },
      { key: FACETS.region, kind: "many", value: (t) => t.region, options: cat.regions },
      { key: FACETS.era, kind: "many", value: (t) => t.era, options: cat.eras },
      { key: FACETS.instrumental, kind: "flag", value: (t) => !t.vocals },
    ],
    search: { text: (t) => [t.title, t.composer, t.performer, ...(t.instruments ?? [])] },
    sorts: [{ key: "catalogue", by: [] }],
    defaultSort: "catalogue",
    defaultPageSize: 10_000,
  };
}

function query(cat: Catalogue, sel: Selection, q = ""): ListQuery {
  const facets: Record<string, string[]> = {};
  for (const [k, v] of Object.entries(sel)) if (v?.length) facets[k] = v.slice();
  return { ...emptyQuery(musicSpec(cat)), q, facets };
}

/** Drop values the catalogue does not declare (a stored selection from an older catalogue). */
export function cleanSelection(cat: Catalogue, sel: Selection | null | undefined): Selection {
  const known: Record<string, readonly string[]> = {
    mood: cat.moods,
    genre: cat.genres,
    region: cat.regions,
    era: cat.eras,
    instrumental: ["1"],
  };
  const out: Selection = {};
  for (const [k, v] of Object.entries(sel ?? {})) {
    const ok = known[k];
    if (!ok || !Array.isArray(v)) continue;
    const kept = v.filter((x) => ok.includes(x));
    if (kept.length) out[k as keyof Selection] = kept;
  }
  return out;
}

/** Is anything narrowed? */
export function isNarrowed(sel: Selection): boolean {
  return Object.values(sel).some((v) => (v?.length ?? 0) > 0);
}

/** The tracks a selection lets through, in catalogue order. Optional free text matches title, composer, performer, instruments. */
export function selectTracks(cat: Catalogue, sel: Selection, text = ""): Track[] {
  return matches(cat.tracks, musicSpec(cat), query(cat, sel, text));
}

/** A predicate for one track, for `draw`'s `allow`. */
export function allowedBy(cat: Catalogue, sel: Selection): (t: Track) => boolean {
  const ids = new Set(selectTracks(cat, sel).map((t) => t.id));
  return (t) => ids.has(t.id);
}

/** For every facet option, how many tracks it would leave given the rest of the selection. */
export function selectionCounts(
  cat: Catalogue,
  sel: Selection,
): Record<string, Record<string, number>> {
  return facetCounts(cat.tracks, musicSpec(cat), query(cat, sel));
}

/** Toggle one value of one facet. */
export function toggle(sel: Selection, key: keyof Selection, value: string): Selection {
  const cur = sel[key] ?? [];
  const nextValues =
    key === FACETS.instrumental
      ? cur.length
        ? []
        : ["1"]
      : cur.includes(value)
        ? cur.filter((v) => v !== value)
        : [...cur, value];
  const out: Selection = { ...sel };
  if (nextValues.length) out[key] = nextValues;
  else delete out[key];
  return out;
}

/** Which values of the catalogue's vocabularies are actually used by some track (offer only those). */
export function usedValues(cat: Catalogue): {
  moods: string[];
  genres: string[];
  regions: string[];
  eras: string[];
} {
  const has = (f: (t: Track) => string[]) => {
    const s = new Set(cat.tracks.flatMap(f));
    return (list: string[]) => list.filter((v) => s.has(v));
  };
  return {
    moods: has((t) => [t.mood])(cat.moods),
    genres: has((t) => t.genres)(cat.genres),
    regions: has((t) => [t.region])(cat.regions),
    eras: has((t) => [t.era])(cat.eras),
  };
}
