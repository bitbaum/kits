/**
 * Places in a piece that somebody means by name: "skip the intro", "to the good
 * part", "from the middle", "how does it end?".
 */
import type { Track } from "./catalogue.js";
import { LOCKS } from "./fit.js";
import type { Heard } from "./hear.js";

export type Moment = "in" | "best" | "middle" | "end";
/** What is known of a piece: its measurements in the catalogue, and what was heard in it, where it was. */
export type Known = { track?: Pick<Track, "sound"> | null; heard?: Heard | null; seconds: number };

/** Where that is, in seconds from the beginning. */
export function placeOf(place: Moment, o: Known): number {
  const { heard, seconds } = o;
  const steady = heard && heard.beats.length > 48 && heard.steady >= LOCKS;
  if (place === "middle") return onBar(heard, seconds / 2);
  if (place === "end") return onBar(heard, Math.max(0, (o.track?.sound?.to ?? seconds) - 30));
  // where it is full: per beat where the beats are known, else by the outline of its loudness
  const full = steady
    ? heard.beats.map((_, i) => (heard.loud[i] ?? 0) + 0.5 * (heard.bass[i] ?? 0))
    : [...(o.track?.sound?.wave ?? "")].map((c) => (c.charCodeAt(0) - 97) / 25);
  if (full.length < 12) return place === "best" ? onBar(heard, seconds * 0.4) : 0;
  const span = steady ? 32 : Math.max(2, Math.round(full.length / 8));
  const at = place === "best" ? arrival(full, span) : entry(full, steady ? 8 : 2);
  return onBar(heard, steady ? (heard.beats[at] ?? 0) : (at / full.length) * seconds);
}

const mean = (full: readonly number[], a: number, z: number) => {
  const part = full.slice(Math.max(0, Math.round(a)), Math.min(full.length, Math.round(z)));
  return part.length ? part.reduce((s, v) => s + v, 0) / part.length : 0;
};

/** Where the music arrives: louder and fuller than what came before, and staying so. Neither the very beginning nor the end; of two alike the later one. */
function arrival(full: readonly number[], span: number): number {
  const worth = (i: number) => {
    const then = mean(full, i, i + span);
    const rise = then - mean(full, i - span / 2, i);
    return then + 0.6 * rise + 0.12 * Math.min(1, i / (full.length * 0.5));
  };
  let best = Math.ceil(full.length * 0.12);
  for (let i = best + 1; i <= full.length * 0.85 - span / 2; i++)
    if (worth(i) > worth(best) + 1e-6) best = i;
  return best;
}

/** Where it has properly come in: the first place from which it is nearly as full as it usually is. One that begins at once has no introduction: 0. */
function entry(full: readonly number[], span: number): number {
  const usual = full.slice().sort((a, b) => a - b)[Math.floor(full.length / 2)] ?? 0;
  for (let i = 0; i < full.length * 0.5; i++)
    if (mean(full, i, i + span) >= usual * 0.82 && (full[i] ?? 0) >= usual * 0.7) return i;
  return 0;
}

/** On the first beat of the bar nearest to it, or of a phrase that begins near it. */
function onBar(h: Heard | null | undefined, seconds: number): number {
  if (!h || h.downs.length < 8) return Math.max(0, seconds);
  const time = (beat: number) => h.beats[beat] ?? 0;
  const near = (from: readonly number[]) =>
    from.reduce((a, b) => (Math.abs(time(b) - seconds) < Math.abs(time(a) - seconds) ? b : a));
  const bar = near(h.downs);
  const begins = h.phrases.map((p) => p.from).filter((f) => Math.abs(f - bar) <= 2 * h.metre);
  return time(begins.length ? near(begins) : bar);
}
