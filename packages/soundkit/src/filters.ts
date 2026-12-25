/**
 * Narrowing a catalogue, through listkit's facets.
 *
 * A listener's "only Passionate, only Night, only from East Asia, no singing" is a list query
 * like any other, so it uses the fleet's one filter model: the empty
 * selection means "everything", several moods are a union, and the counts
 * beside each option are taken with that facet's own selection lifted.
 */
import { emptyQuery, facetCounts, matches, type ListSpec, type ListQuery } from "@bitbaum/listkit";
import { createSearch, type Searcher } from "@bitbaum/searchkit";
import type { Catalogue, Track } from "./catalogue.js";
import { folded } from "./letters.js";

/** Facet keys, stable: they are stored in a listener's preferences and may appear in a URL. */
export const FACETS = {
  vibe: "vibe",
  mood: "mood",
  genre: "genre",
  region: "region",
  era: "era",
  instrument: "instrument",
  length: "length",
  instrumental: "instrumental",
} as const;

/** How long a piece is: under three minutes, three to six, longer. */
export const LENGTHS = ["short", "medium", "long"] as const;
export function lengthOf(t: Track): (typeof LENGTHS)[number] {
  return t.seconds < 180 ? "short" : t.seconds <= 360 ? "medium" : "long";
}

/** Every instrument some track names, the most used first, then by name. */
export function instrumentsOf(cat: Catalogue): string[] {
  const n = new Map<string, number>();
  for (const t of cat.tracks)
    for (const i of new Set(t.instruments ?? [])) n.set(i, (n.get(i) ?? 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "en")).map(([i]) => i);
}

/** A selection: facet key → chosen values. `{}` is "everything". */
export type Selection = Partial<Record<(typeof FACETS)[keyof typeof FACETS], string[]>>;

/** The listkit spec for a catalogue: vibe, mood, genre, region, era, instrument and length (any of the chosen), and "instrumental only". */
export function musicSpec(cat: Catalogue): ListSpec<Track> {
  return {
    facets: [
      { key: FACETS.vibe, kind: "many", value: (t) => t.vibes ?? [], options: cat.vibes ?? [] },
      { key: FACETS.mood, kind: "many", value: (t) => t.mood, options: cat.moods },
      { key: FACETS.genre, kind: "many", value: (t) => t.genres, options: cat.genres },
      { key: FACETS.region, kind: "many", value: (t) => t.region ?? [], options: cat.regions },
      { key: FACETS.era, kind: "many", value: (t) => t.era, options: cat.eras },
      {
        key: FACETS.instrument,
        kind: "many",
        value: (t) => t.instruments ?? [],
        options: instrumentsOf(cat),
      },
      { key: FACETS.length, kind: "many", value: lengthOf, options: [...LENGTHS] },
      { key: FACETS.instrumental, kind: "flag", value: (t) => t.vocals === false },
    ],
    search: {
      text: (t) => [
        t.title,
        t.work,
        t.composer,
        t.performer,
        t.region,
        t.era,
        ...t.genres,
        ...(t.vibes ?? []),
        ...(t.instruments ?? []),
      ],
    },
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
    vibe: cat.vibes ?? [],
    mood: cat.moods,
    genre: cat.genres,
    region: cat.regions,
    era: cat.eras,
    instrument: instrumentsOf(cat),
    length: LENGTHS,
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

const searchers = new WeakMap<Catalogue, Searcher<Track>>();

/**
 * The tracks a person meant by what they typed, the best first. Unlike
 * `selectTracks`' text, this is searchkit's search: it forgives a slip of the
 * finger ("gymnopdie"), takes the beginning of a word while it is typed
 * ("noct"), and reads "Gymnopedie" as "Gymnopédie". A title counts for more
 * than a composer, a composer for more than a player or an instrument. With a
 * selection, only among what it lets through; with nothing typed, the
 * selection in catalogue order.
 */
export function findTracks(cat: Catalogue, text: string, sel: Selection = {}): Track[] {
  const typed = text.trim();
  if (!typed) return selectTracks(cat, sel);
  let searcher = searchers.get(cat);
  if (!searcher) {
    searcher = createSearch(cat.tracks, {
      fields: [
        { name: "title", get: (t) => t.title },
        { name: "work", get: (t) => t.work },
        { name: "composer", get: (t) => t.composer },
        { name: "performer", get: (t) => t.performer },
        { name: "instruments", get: (t) => t.instruments },
        { name: "genres", get: (t) => t.genres },
        { name: "vibes", get: (t) => t.vibes },
      ],
    });
    searchers.set(cat, searcher);
  }
  const among = Object.keys(sel).length ? new Set(selectTracks(cat, sel).map((t) => t.id)) : null;
  return searcher
    .search(typed)
    .map((hit) => hit.item)
    .filter((t) => !among || among.has(t.id));
}

const said = (s: string) => folded(s).split(/[^a-z0-9]+/);
/**
 * The tracks that are called what somebody types, the best first: every word of
 * it begins a word of the title, the composer or the player. A sentence about
 * the sound ("dark and slow") calls none, so an app can tell a name from a wish
 * while it is typed.
 */
export function tracksCalled(cat: Catalogue, text: string): Track[] {
  const typed = said(text).filter((w) => w.length > 2);
  if (!typed.length) return [];
  return findTracks(cat, text).filter((t) => {
    const names = said(`${t.title} ${t.composer} ${t.performer ?? ""}`);
    return typed.every((w) => names.some((n) => n.startsWith(w)));
  });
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
  vibes: string[];
  moods: string[];
  genres: string[];
  regions: string[];
  eras: string[];
  instruments: string[];
  lengths: string[];
} {
  const has = (f: (t: Track) => string[]) => {
    const s = new Set(cat.tracks.flatMap(f));
    return (list: string[]) => list.filter((v) => s.has(v));
  };
  return {
    vibes: has((t) => t.vibes ?? [])(cat.vibes ?? []),
    moods: has((t) => [t.mood])(cat.moods),
    genres: has((t) => t.genres)(cat.genres),
    regions: has((t) => (t.region ? [t.region] : []))(cat.regions),
    eras: has((t) => [t.era])(cat.eras),
    instruments: instrumentsOf(cat),
    lengths: has((t) => [lengthOf(t)])([...LENGTHS]),
  };
}
