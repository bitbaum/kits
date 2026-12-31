/**
 * What to put beside the piece that plays, and what each would bring.
 *
 * Asked of measurements alone (`Sound`), so a whole catalogue is answered at
 * once. `fitOver` then says exactly how one of them is laid over, from the
 * beats and the harmony of both.
 *
 * There is not one good answer but kinds of answers, and a person knows at once
 * which they want: under a piano a beat, or a still ground, over a beat a tune.
 * Only what can be heard together is offered for that (fit.ts: `comesAs`), and
 * what cannot is offered for afterwards.
 */
import type { Track } from "./catalogue.js";
import {
  beatsOf,
  comesAs,
  notesScore,
  rubOf,
  NOTES_MOST,
  type BeatFit,
  type Comes,
  type Side,
} from "./fit.js";
import { beatIn, energyOf, soundDistance } from "./sound.js";

/**
 * `beat` gives its drums to a piece that has none. `ground` lies still below
 * it. `tune` lies over a piece that has a beat. `step` goes on in the same step,
 * with its drums first. `next` follows well, but not at the same time. `turn`
 * follows too, and sounds like nothing before it.
 */
export type PartnerKind = "beat" | "ground" | "tune" | "step" | "next" | "turn";

export type Partner = {
  track: Track;
  kind: PartnerKind;
  /** 0–1: how well it suits as this kind. */
  suits: number;
  /** What of it would be heard, how far it would be moved, in whose time it would be, and how fast. */
  comes: Comes;
  semitones: number;
  beat: BeatFit;
  rate: number;
};

export type PartnerOptions = {
  /** How badly one follows the other, 0–1 (`matcher().cost`). Without it, how different they sound. */
  cost?: (a: Track, b: Track) => number;
  /** How much this listener would like it: 1 where nothing is known (`recommender().odds`). */
  odds?: (t: Track) => number;
  /** Not these: on a deck already, or just played. */
  without?: Iterable<string>;
  /** Speed and semitones the playing piece is played with. */
  rate?: number;
  shift?: number;
  /**
   * How near two pieces are in what they are, 0–1. Default `kinOf`, which knows
   * the genres of Klangy's catalogue; another catalogue says it its own way.
   */
  kin?: (a: Track, b: Track) => number;
  /** How many of each kind. Default 3. */
  each?: number;
  /** 0 the best, 1 the next best… for "others". */
  take?: number;
};

const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));

/** How much an offer loses that sounds just like one of the last few offered. */
const ALIKE = 0.25;
const LATELY = 6;

/** What the catalogue's genres belong to: music made with machines, written for players, or handed down. */
const FAMILY: Record<string, "machines" | "written" | "handed"> = {
  Electronic: "machines",
  Techno: "machines",
  House: "machines",
  "Drum & Bass": "machines",
  Dubstep: "machines",
  IDM: "machines",
  Classical: "written",
  Piano: "written",
  Choral: "written",
  "Early music": "written",
  Opera: "written",
  World: "handed",
};
/** Too wide to say that two pieces are of one kind. */
const WIDE = new Set(["Electronic", "Classical", "World"]);

/** Going from `a` to `b` leaves one kind of music for another: which ones. `null` where they share a kind. */
export function crossing(a: Track, b: Track): { from: string; to: string } | null {
  const [ga, gb] = [a.genres ?? [], b.genres ?? []];
  const narrow = (g: readonly string[]) => g.find((x) => !WIDE.has(x));
  const [na, nb] = [narrow(ga), narrow(gb)];
  if (ga.some((g) => !WIDE.has(g) && gb.includes(g))) return null;
  // one that is only called by a wide name belongs to whatever shares that name
  if ((!na || !nb) && ga.some((g) => gb.includes(g))) return null;
  const [from, to] = [na ?? ga[0], nb ?? gb[0]];
  return from && to && from !== to ? { from, to } : null;
}

/** Below this two pieces are not of a kind: one is offered beside the other only as a turn nobody expects. */
export const KIN_LEAST = 0.25;

/**
 * How near two pieces are in what they are, 0–1: the kind of music most, then
 * what plays it, then when it is from. `soundDistance` is how they sound; this
 * is what a person would call them, and why a duduk is not offered over drum
 * and bass although its notes agree. Ambient stands between the families.
 * Where nobody has said what one of them is (somebody's own file), how alike
 * they sound stands in for it.
 */
export function kinOf(a: Track, b: Track): number {
  const [ga, gb] = [a.genres ?? [], b.genres ?? []];
  if (!ga.length || !gb.length) return 1 - (soundDistance(a, b) ?? 0.5);
  const family = (g: readonly string[]) => new Set(g.map((x) => FAMILY[x]).filter(Boolean));
  const [fa, fb] = [family(ga), family(gb)];
  const kind = ga.some((g) => !WIDE.has(g) && gb.includes(g))
    ? 1
    : [...fa].some((f) => fb.has(f))
      ? 0.75
      : ga.includes("Ambient") || gb.includes("Ambient")
        ? 0.45
        : 0;
  const plays = (a.instruments ?? []).some((i) => (b.instruments ?? []).includes(i)) ? 1 : 0;
  const era = a.era && a.era === b.era ? 1 : 0;
  return 0.65 * kind + 0.2 * plays + 0.15 * era;
}

/** The smallest move that lets two sets of notes agree. */
function moved(a: readonly number[], b: readonly number[], shift: number) {
  let best = { up: 0, rub: 1, value: -Infinity };
  for (let up = -NOTES_MOST; up <= NOTES_MOST; up++) {
    const rub = rubOf(a, b, up - shift);
    const value = notesScore(rub) - 0.03 * Math.abs(up);
    if (value > best.value) best = { up, rub, value };
  }
  return best;
}

/** A piece as far as it decides what of it can be heard with another. */
const sideOf = (t: Track): Side => {
  const s = t.sound;
  return {
    steady: s?.steady ?? 0,
    bpm: s?.bpm ?? s?.tempo ?? 0,
    // a tempo somebody plays in is only there where every beat of it is known
    sure: s?.tempo ? 1 : 0,
    ...(s?.hard === undefined ? {} : { hard: s.hard }),
    tonal: s?.tonal ?? 0.7,
    drums: beatIn(s) > 0,
    sings: t.vocals === true,
  };
};

/** One piece beside another, as every kind it could be taken for: what it is at the same time first. */
function asPartner(a: Track, t: Track, o: PartnerOptions): Partner[] {
  const mine = a.sound;
  const s = t.sound;
  if (!mine?.notes || !s?.notes) return [];
  const [here, there] = [sideOf(a), sideOf(t)];
  const beat = beatsOf(here, there, o.rate ?? 1);
  const comes = comesAs(here, there, beat.is);
  const { up, rub } = moved(mine.notes, s.notes, o.shift ?? 0);
  const notes = notesScore(rub) - 0.03 * Math.abs(up);
  const far = soundDistance(a, t) ?? 0.5;
  const cost = o.cost?.(a, t) ?? far;
  const liked = clamp(0.5 + 0.35 * Math.log2(Math.max(0.1, o.odds?.(t) ?? 1)));
  /** 1 as fast as it was recorded, 0 bent as far as it goes. */
  const itself = beat.is === "floats" ? 1 : 1 - Math.abs(beat.rate - 1) / 0.2;
  const kin = o.kin?.(a, t) ?? kinOf(a, t);
  /** What is offered beside a piece is of its kind first; a beat under a still piece is the one thing that need not be. */
  const near = 0.5 + 0.5 * kin;
  const out: Partner[] = [];
  const put = (kind: PartnerKind, value: number, now: Comes = comes) =>
    out.push({
      track: t,
      kind,
      suits: clamp(0.85 * value + 0.15 * liked),
      comes: now,
      semitones: now === "drums" || now === "after" ? 0 : up,
      beat: beat.is,
      rate: now === "after" ? 1 : beat.rate,
    });
  if (comes !== "after" && (kin >= KIN_LEAST || (there.drums && !here.drums))) {
    if (there.drums && here.drums)
      put("step", near * (0.45 * itself + 0.35 * (1 - cost) + 0.2 * notes));
    else if (there.drums) {
      // a still piece asks for a soft beat, a stirring one stands a hard one
      const soft = 1 - Math.abs((s.punch ?? 0.5) - (0.3 + 0.5 * energyOf(a)));
      put(
        "beat",
        (0.8 + 0.2 * kin) * (0.4 * itself + 0.35 * soft + 0.25 * clamp((s.drums ?? 0) / 0.5)),
      );
    } else if (here.drums || comes === "over")
      put(
        "tune",
        near * (0.35 * notes + 0.25 * itself + 0.2 * (s.tonal ?? 0.5) + 0.2 * (1 - cost)),
      );
    else put("ground", near * (0.45 * notes + 0.3 * (1 - (s.motion ?? 0.5)) + 0.25 * (1 - cost)));
  }
  put("next", (0.6 + 0.4 * kin) * (1 - cost), "after");
  // A turn nobody expects is still one that can be followed: another kind of music that has
  // something in common with this one, and not the piece that is furthest from it in every way.
  if (kin >= KIN_LEAST) {
    const bridge = 1 - Math.abs(kin - 0.45) / 0.55;
    put("turn", 0.35 * notes + 0.3 * clamp(far / 0.6) + 0.35 * bridge, "after");
  }
  return out;
}

/** Any piece beside `a`, whoever chose it: what it brings, and how well it suits. Null when one of them is not measured. */
export const partnerOf = (a: Track, t: Track, o: PartnerOptions = {}): Partner | null =>
  asPartner(a, t, o)[0] ?? null;

/**
 * Every piece that may come after `a`, each as well as it would: nothing is left out for being offered beside it
 * already, and none is held back for sounding like another. For whoever has to find a way through the whole
 * catalogue (`chooseNext` with a heading), where `partnersFor` shows a few of each kind to a person.
 */
export function followersOf(a: Track, pool: readonly Track[], o: PartnerOptions = {}): Partner[] {
  if (!a.sound?.notes) return [];
  const without = new Set([a.id, ...(o.without ?? [])]);
  const out: Partner[] = [];
  for (const t of pool) {
    if (without.has(t.id)) continue;
    const ways = asPartner(a, t, o).filter((p) => p.kind === "step" || p.kind === "next");
    const best = ways.sort((x, y) => y.suits - x.suits)[0];
    if (best) out.push(best);
  }
  return out;
}

/**
 * What goes with `a`, by what it brings; the kinds in the order in which they
 * are worth offering, and none that has nothing to offer. The last is what may
 * follow it (`next`), and the last of those is one nobody would expect (`turn`).
 */
export function partnersFor(
  a: Track,
  pool: readonly Track[],
  o: PartnerOptions = {},
): { kind: Exclude<PartnerKind, "turn">; list: Partner[] }[] {
  if (!a.sound?.notes) return [];
  const without = new Set([a.id, ...(o.without ?? [])]);
  const each = o.each ?? 3;
  const found = new Map<PartnerKind, Partner[]>();
  for (const t of pool) {
    if (without.has(t.id)) continue;
    for (const p of asPartner(a, t, o)) found.set(p.kind, [...(found.get(p.kind) ?? []), p]);
  }
  const taken = new Set<string>();
  const best = (kind: PartnerKind, many: number, skip: number) => {
    const left = new Set(
      (found.get(kind) ?? []).filter(
        (p) => kind !== "turn" || !a.composer || p.track.composer !== a.composer,
      ),
    );
    const list: Partner[] = [];
    while (left.size && list.length < skip + many) {
      let next: { p: Partner; value: number } | null = null;
      for (const p of left) {
        // three that sound alike are one offer, and so are three by one person
        const lately = list.slice(-LATELY);
        // of somebody's own files it is often not known who made them: that is no name they share
        if (p.track.composer && lately.some((x) => x.track.composer === p.track.composer)) continue;
        const like = lately.reduce(
          (m, x) => Math.max(m, 1 - (soundDistance(p.track, x.track) ?? 1)),
          0,
        );
        const value = p.suits - ALIKE * like;
        if (!taken.has(p.track.id) && value > (next?.value ?? -Infinity)) next = { p, value };
      }
      if (!next) break;
      left.delete(next.p);
      list.push(next.p);
    }
    const now = list.slice(skip);
    for (const p of now) taken.add(p.track.id);
    return now;
  };
  const take = o.take ?? 0;
  const kinds = beatIn(a.sound)
    ? (["tune", "step"] as const)
    : (["beat", "ground", "tune"] as const);
  const beside = kinds.map((kind) => ({ kind, list: best(kind, each, take * each) }));
  const after = Math.max(1, each - 1);
  const next = [...best("next", after, take * after), ...best("turn", each - after, take)];
  return [...beside, { kind: "next" as const, list: next }].filter((k) => k.list.length);
}
