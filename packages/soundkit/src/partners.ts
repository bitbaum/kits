/**
 * What to put beside the piece that plays, and what each would bring.
 *
 * Asked of measurements alone (`Sound`), so a whole catalogue is answered at
 * once. `fitOver` then says exactly how one of them is laid over, from the
 * beats and the harmony of both.
 *
 * There is not one good answer but kinds of answers, and a person knows at once
 * which they want: under a piano a beat, over a beat a tune, more of the same,
 * or something nobody expected.
 */
import type { Track } from "./catalogue.js";
import { beatsOf, LOCKS, notesScore, rubOf, type BeatFit } from "./fit.js";
import { energyOf, soundDistance } from "./sound.js";

/**
 * `beat` gives a beat to a piece without one. `tune` lays something without a
 * beat over one that has it. `step` goes on in the same step. `alike` sounds
 * like it. `turn` sounds like nothing before it, and its notes still agree.
 */
export type PartnerKind = "beat" | "tune" | "step" | "alike" | "turn";

export type Partner = {
  track: Track;
  kind: PartnerKind;
  /** 0–1: how well it suits as this kind. */
  suits: number;
  /** How far it would be moved, and what its beat would do. */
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
  /** How many of each kind. Default 3. */
  each?: number;
  /** 0 the best, 1 the next best… for "others". */
  take?: number;
};

const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));

/** The smallest move that lets two sets of notes agree. */
function moved(a: readonly number[], b: readonly number[], shift: number) {
  let best = { up: 0, rub: 1, value: -Infinity };
  for (let up = -3; up <= 3; up++) {
    const rub = rubOf(a, b, up - shift);
    const value = notesScore(rub) - 0.03 * Math.abs(up);
    if (value > best.value) best = { up, rub, value };
  }
  return best;
}

const locks = (t: Track) => (t.sound?.steady ?? 0) >= LOCKS;
const pulse = (t: Track) => ({ steady: t.sound?.steady ?? 0, bpm: t.sound?.bpm ?? 0 });

/** One piece beside another, as every kind it could be taken for. */
function asPartner(a: Track, t: Track, o: PartnerOptions): Partner[] {
  const mine = a.sound;
  const s = t.sound;
  if (!mine?.notes || !s?.notes) return [];
  const { up, rub } = moved(mine.notes, s.notes, o.shift ?? 0);
  const notes = notesScore(rub) - 0.03 * Math.abs(up);
  const beat = beatsOf(pulse(a), pulse(t), o.rate ?? 1);
  const far = soundDistance(a, t) ?? 0.5;
  const cost = o.cost?.(a, t) ?? far;
  const liked = clamp(0.5 + 0.35 * Math.log2(Math.max(0.1, o.odds?.(t) ?? 1)));
  // two voices at once are never music
  const voices = a.vocals && t.vocals ? 0.3 : 1;
  const out: Partner[] = [];
  const put = (kind: PartnerKind, value: number) =>
    out.push({
      track: t,
      kind,
      suits: voices * clamp(0.85 * value + 0.15 * liked),
      semitones: up,
      beat: beat.is,
      rate: beat.rate,
    });
  if (beat.is === "brings") {
    // a still piece asks for a soft beat, a stirring one stands a hard one
    const wants = 0.3 + 0.5 * energyOf(a);
    const soft = 1 - Math.abs((s.punch ?? 0.5) - wants);
    put("beat", 0.55 * notes + 0.3 * soft + 0.15 * (1 - (s.tonal ?? 0.5)));
  } else if (beat.is === "floats")
    put("tune", 0.6 * notes + 0.25 * (s.tonal ?? 0.5) + 0.15 * (1 - cost));
  else if (beat.is === "step")
    put("step", 0.35 * notes + 0.35 * (1 - Math.abs(beat.rate - 1) / 0.2) + 0.3 * (1 - cost));
  else if (beat.is === "free") put("alike", 0.35 * notes + 0.65 * (1 - cost));
  put("turn", (beat.is === "apart" ? 0.3 : 1) * (0.6 * notes + 0.4 * clamp(far / 0.6)));
  return out;
}

/** Any piece beside `a`, whoever chose it: what it brings, and how well it suits. Null when one of them is not measured. */
export const partnerOf = (a: Track, t: Track, o: PartnerOptions = {}): Partner | null =>
  asPartner(a, t, o)[0] ?? null;

/** What goes beside `a`, by what it brings; the kinds in the order in which they are worth offering. */
export function partnersFor(
  a: Track,
  pool: readonly Track[],
  o: PartnerOptions = {},
): { kind: PartnerKind; list: Partner[] }[] {
  if (!a.sound?.notes) return [];
  const without = new Set([a.id, ...(o.without ?? [])]);
  const each = o.each ?? 3;
  const kinds: PartnerKind[] = locks(a) ? ["tune", "step", "turn"] : ["beat", "alike", "turn"];
  const found = new Map<PartnerKind, Partner[]>(kinds.map((k) => [k, []]));
  for (const t of pool)
    if (!without.has(t.id) && !(a.vocals && t.vocals))
      for (const p of asPartner(a, t, o)) if (p.beat !== "apart") found.get(p.kind)?.push(p);

  const taken = new Set<string>();
  return kinds.map((kind) => {
    const list: Partner[] = [];
    let skip = (o.take ?? 0) * each;
    const by = new Set<string>(); // not twice the same name in one breath
    for (const p of (found.get(kind) ?? []).sort((x, y) => y.suits - x.suits)) {
      if (list.length === each) break;
      // of somebody's own files it is often not known who made them: that is no name they share
      if (taken.has(p.track.id) || (p.track.composer && by.has(p.track.composer))) continue;
      if (kind === "turn" && a.composer && p.track.composer === a.composer) continue;
      by.add(p.track.composer);
      if (by.size > 12) by.clear();
      if (skip-- > 0) continue;
      taken.add(p.track.id);
      list.push(p);
    }
    return { kind, list };
  });
}
