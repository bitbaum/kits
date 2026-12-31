/**
 * Music to fall asleep to: what in a recording could wake somebody, and how
 * restful that leaves it.
 *
 * What wakes a sleeper is not how loud a sound is but how far, and how fast, it
 * stands out from what was there before: people who sleep hardly react to a step
 * of 6 dB and mostly do to one of 17, and a sound that rises by 10 dB a second
 * wakes like one that is about 2.5 dB louder (from studies of noise at night; that
 * it holds for music is an inference). Slowness as such says little: a slow
 * piano whose notes die away startles with every note, a machine that hums does
 * not. A beat, a voice and brilliance keep people awake as well, but less.
 */
import type { Track } from "./catalogue.js";
import { LOCKS } from "./fit.js";
import type { Sound } from "./sound.js";

/** So often it is measured, in seconds. */
const EVERY = 0.025;
/** A sound level meter's "fast": as long as the ear takes to feel how loud something is. */
const FAST = 0.125;
/** One is used to what the last ten seconds were like. */
const USED = 10;
/** So far under its mean loudness the quiet of a bedroom covers a recording that is played softly. */
const ROOM = 10;
/** A rise of so many dB in a second counts as one dB more. */
const PER_DB = 4;
/** Faster than this, in dB a second, nothing rises for the ear. */
const FASTEST = 60;
/** How much time is one moment, in seconds: a chord is not four surprises. */
const MOMENT = 2;

const middle = (part: Float32Array): number => {
  const s = part.sort();
  return s[s.length >> 1] ?? -100;
};

/** How loud it is for the ear (A-weighted), in dB, 40 times a second. */
function loudness(data: Float32Array, rate: number): Float32Array {
  const hop = Math.round(rate * EVERY);
  const out = new Float32Array(Math.floor(data.length / hop));
  const k = 1 - Math.exp(-1 / (FAST * rate));
  // the A curve below 6000 Hz is four gentle filters that take the bass away
  const keep = [20.6, 20.6, 107.7, 737.9].map((hz) => 1 / (1 + (2 * Math.PI * hz) / rate));
  const was = new Float64Array(4);
  const now = new Float64Array(4);
  let power = 0;
  for (let i = 0; i < out.length * hop; i++) {
    let v = data[i] as number;
    for (let f = 0; f < 4; f++) {
      const y = (keep[f] as number) * ((now[f] as number) + v - (was[f] as number));
      was[f] = v;
      now[f] = y;
      v = y;
    }
    power += k * (v * v - power);
    if ((i + 1) % hop === 0) out[(i + 1) / hop - 1] = 10 * Math.log10(1.58 * power + 1e-10);
  }
  return out;
}

/**
 * How far its sounds stand out from what was there before, in dB, with what a
 * quick rise adds: as far as about once a minute, and at the worst moment.
 * `data`: one channel, at 11000 samples a second or more.
 */
export function suddenOf(data: Float32Array, rate: number): [minute: number, worst: number] {
  const level = loudness(data, rate);
  const n = level.length;
  if (n * EVERY < MOMENT) return [0, 0];
  let sum = 0;
  for (const v of level) sum += 10 ** (v / 10);
  const room = 10 * Math.log10(sum / n) - ROOM;
  const used = Math.round(USED / EVERY);
  const half = Math.round(0.5 / EVERY);
  const quarter = Math.round(0.25 / EVERY);
  const moment = Math.round(MOMENT / EVERY);
  const found: number[] = [];
  let before = room;
  for (let from = 0; from < n; from += moment) {
    let most = 0;
    for (let i = Math.max(from, quarter); i < Math.min(n, from + moment); i++) {
      if (i % half === 0 || before === room)
        before = Math.max(room, middle(level.slice(Math.max(0, i - used), Math.max(half, i))));
      const now = level[i] as number;
      if (now <= room) continue;
      let low = now;
      for (let j = i - quarter; j < i; j++) low = Math.min(low, level[j] as number);
      const rise = Math.min(FASTEST, (now - Math.max(room, low)) / 0.25);
      most = Math.max(most, now - before + rise / PER_DB);
    }
    found.push(most);
  }
  found.sort((a, b) => b - a);
  const once = Math.min(found.length - 1, Math.round((n * EVERY) / 60));
  const round = (v: number) => Math.round(v * 10) / 10;
  return [round(found[once] as number), round(found[0] as number)];
}

/** From here on it is music one can fall asleep to. */
export const RESTFUL = 0.5;
/** What a clear pulse takes away: enough that soft drum and bass is not counted among lullabies. */
const PULSE = 0.35;

const share = (v: number, from: number, to: number) =>
  Math.min(1, Math.max(0, (v - from) / (to - from)));

/** 0–1: how well one can fall asleep to it; null where nobody has measured that. */
export function restOf(t: Pick<Track, "vocals"> & { sound?: Sound | undefined }): number | null {
  const s = t.sound;
  if (!s?.sudden) return null;
  const [minute, worst] = s.sudden;
  const still = 1 - share(0.6 * minute + 0.4 * worst, 9, 25);
  const beat = (s.steady ?? 0) >= LOCKS ? share(s.hard ?? 0, 7, 14) : 0;
  // what grows and grows gets loud without a single step, and much that happens is much to listen to
  const grows = share(s.range, 0.6, 1);
  const busy = share(s.motion, 0.5, 1);
  const awake = 0.45 * beat + 0.25 * grows + 0.2 * busy + 0.15 * share(s.bright, 0.6, 1);
  // A beat that is counted and has drums in it is a clear pulse, however softly
  // the drums are struck: listeners rate music with a clearer pulse as keeping
  // awake (Kirk et al. 2025, 108 listeners, 56 excerpts).
  const pulse = (s.steady ?? 0) >= LOCKS ? share(s.drums ?? 0, 0.1, 0.4) : 0;
  return Math.max(0, still - awake - PULSE * pulse - (t.vocals ? 0.25 : 0));
}
