/**
 * Chance that is the same for everyone today.
 *
 * A seed of the day makes every visitor's draw identical on a given day and
 * different tomorrow: the music "of the day" is a fact a listener can share,
 * and a test can pin. No Math.random anywhere in this package.
 */

/** A number in [0, 1) from a 32-bit integer (mulberry32's mixing step). */
export function seeded(n: number): number {
  let a = (n + 0x6d2b79f5) | 0;
  let z = Math.imul(a ^ (a >>> 15), 1 | a);
  z = (z + Math.imul(z ^ (z >>> 7), 61 | z)) ^ z;
  a = (z ^ (z >>> 14)) >>> 0;
  return a / 4294967296;
}

/** Days since 1970-01-01 in the date's own local time: midnight where the listener is starts a new day. */
export function dayNumber(date: Date): number {
  return Math.floor((date.getTime() - date.getTimezoneOffset() * 60000) / 86400000);
}

/** The seed for the `step`th draw of `day`. */
export function drawSeed(day: number, step: number): number {
  return (Math.imul(day + 1, 2654435761) ^ Math.imul(step + 1, 40503)) >>> 0;
}

/**
 * Index chosen by weight: `r` in [0, 1) scaled by the total weight, walked
 * until the running sum reaches it. Zero weights are never chosen unless all
 * are zero (then the first is).
 */
export function weightedIndex(weights: readonly number[], r: number): number {
  const sum = weights.reduce((a, b) => a + Math.max(0, b), 0);
  if (!(sum > 0)) return 0;
  const target = r * sum;
  let k = 0;
  for (let acc = Math.max(0, weights[0] ?? 0); acc < target && k < weights.length - 1;) {
    k++;
    acc += Math.max(0, weights[k] ?? 0);
  }
  return k;
}

/** The ids in today's order: a Fisher–Yates shuffle seeded by the day. Same day, same order. */
export function dailyOrder<T>(items: readonly T[], day: number): T[] {
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(seeded(drawSeed(day, i)) * (i + 1));
    [out[i], out[j]] = [out[j] as T, out[i] as T];
  }
  return out;
}
