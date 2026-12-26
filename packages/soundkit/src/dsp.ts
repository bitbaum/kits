/**
 * The arithmetic of sound, without a browser: everything here takes and gives
 * plain arrays of samples, so it runs in a page, in a worker and in a test.
 */

/** In-place FFT of a power-of-two length: two halvings at a time (radix 4). */
export function fft(re: Float32Array, im: Float32Array): void {
  const n = re.length;
  const { swaps, turns } = planOf(n);
  for (let s = 0; s < swaps.length; s += 2) {
    const i = swaps[s] as number;
    const j = swaps[s + 1] as number;
    const a = re[i] as number;
    re[i] = re[j] as number;
    re[j] = a;
    const b = im[i] as number;
    im[i] = im[j] as number;
    im[j] = b;
  }
  let q = 1;
  if (isOdd(n)) {
    for (let i = 0; i < n; i += 2) {
      const a = re[i] as number;
      const b = im[i] as number;
      const c = re[i + 1] as number;
      const d = im[i + 1] as number;
      re[i] = a + c;
      im[i] = b + d;
      re[i + 1] = a - c;
      im[i + 1] = b - d;
    }
    q = 2;
  }
  let from = 0; // where the turns of this step begin
  for (; 4 * q <= n; q *= 4) {
    for (let block = 0; block < n; block += 4 * q)
      for (let i = block, t = from; i < block + q; i++, t += 6) {
        const j = i + q;
        const k = j + q;
        const l = k + q;
        const ar = re[i] as number;
        const ai = im[i] as number;
        let r = re[j] as number;
        let m = im[j] as number;
        let c = turns[t] as number;
        let s = turns[t + 1] as number;
        const br = r * c - m * s;
        const bi = r * s + m * c;
        r = re[k] as number;
        m = im[k] as number;
        c = turns[t + 2] as number;
        s = turns[t + 3] as number;
        const cr = r * c - m * s;
        const ci = r * s + m * c;
        r = re[l] as number;
        m = im[l] as number;
        c = turns[t + 4] as number;
        s = turns[t + 5] as number;
        const dr = r * c - m * s;
        const di = r * s + m * c;
        re[i] = ar + br + (cr + dr);
        im[i] = ai + bi + (ci + di);
        re[j] = ar - br + (ci - di);
        im[j] = ai - bi - (cr - dr);
        re[k] = ar + br - (cr + dr);
        im[k] = ai + bi - (ci + di);
        re[l] = ar - br - (ci - di);
        im[l] = ai - bi + (cr - dr);
      }
    from += 6 * q;
  }
}

/** Whether `n`, a power of two, is one that no number of steps of four leads to. */
const isOdd = (n: number) => Math.log2(n) % 2 === 1;
type Plan = { /** Which places change with each other. */ swaps: Uint32Array; turns: Float64Array };
const plans = new Map<number, Plan>();
function planOf(n: number): Plan {
  let p = plans.get(n);
  if (!p) {
    const swaps: number[] = [];
    for (let i = 1, j = 0; i < n; i++) {
      let bit = n >> 1;
      for (; j & bit; bit >>= 1) j ^= bit;
      j ^= bit;
      if (i < j) swaps.push(i, j);
    }
    const turns: number[] = [];
    for (let q = isOdd(n) ? 2 : 1; 4 * q <= n; q *= 4)
      for (let k = 0; k < q; k++)
        for (const by of [2, 1, 3]) {
          const turn = (-2 * Math.PI * k * by) / (4 * q);
          turns.push(Math.cos(turn), Math.sin(turn));
        }
    p = { swaps: Uint32Array.from(swaps), turns: Float64Array.from(turns) };
    plans.set(n, p);
  }
  return p;
}

/**
 * How strong everything is that sounds, from low to high (its power, `size / 2`
 * numbers), in `count` frames that begin `hop` samples apart. Two frames go
 * through one transform, one as its real part and one as its imaginary: they
 * come apart again by symmetry, in half the time. `each` gets the same array
 * every time, and what it does not keep is written over.
 */
export function framesOf(
  x: Float32Array,
  { size, hop, count, from = 0 }: { size: number; hop: number; count: number; from?: number },
  each: (power: Float64Array, frame: number) => void,
): void {
  const w = hann(size);
  const re = new Float32Array(size);
  const im = new Float32Array(size);
  const one = new Float64Array(size / 2);
  const two = new Float64Array(size / 2);
  for (let f = 0; f < count; f += 2) {
    const a = from + f * hop;
    const pair = f + 1 < count;
    for (let i = 0; i < size; i++) {
      const by = w[i] as number;
      re[i] = (x[a + i] ?? 0) * by;
      im[i] = pair ? (x[a + hop + i] ?? 0) * by : 0;
    }
    fft(re, im);
    one[0] = (re[0] as number) ** 2;
    two[0] = (im[0] as number) ** 2;
    for (let k = 1; k < size / 2; k++) {
      const r = re[k] as number;
      const i = im[k] as number;
      const s = re[size - k] as number;
      const j = im[size - k] as number;
      one[k] = ((r + s) * (r + s) + (i - j) * (i - j)) / 4;
      two[k] = ((i + j) * (i + j) + (s - r) * (s - r)) / 4;
    }
    each(one, f);
    if (pair) each(two, f + 1);
  }
}

export function hann(n: number): Float32Array {
  return Float32Array.from({ length: n }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n));
}

/** One channel at about `rate` samples a second, by averaging neighbours: enough to analyse, not to hear. */
export function monoAt(channels: readonly Float32Array[], from: number, rate: number) {
  const step = Math.max(1, Math.round(from / rate));
  const n = Math.floor((channels[0]?.length ?? 0) / step);
  const out = new Float32Array(n);
  for (const c of channels)
    for (let i = 0; i < n; i++) {
      let sum = 0;
      for (let j = i * step; j < (i + 1) * step; j++) sum += c[j] as number;
      out[i] = (out[i] as number) + sum / (step * channels.length);
    }
  return { data: out, rate: from / step };
}

/** The sample at a place between samples (four-point, third order). */
function between(d: Float32Array, x: number): number {
  const i = Math.floor(x);
  if (i < 1 || i + 2 >= d.length) return i >= 0 && i < d.length ? (d[i] as number) : 0;
  const f = x - i;
  const a = d[i - 1] as number;
  const b = d[i] as number;
  const c = d[i + 1] as number;
  const e = d[i + 2] as number;
  return b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - e + f * (3 * (b - c) + e - a)));
}

/** Play faster (`by` > 1) and higher, as a tape does. */
export function resample(d: Float32Array, by: number): Float32Array {
  const out = new Float32Array(Math.floor(d.length / by));
  for (let i = 0; i < out.length; i++) out[i] = between(d, i * by);
  return out;
}

/** Points that say which second of the source is heard at which second of the result; both rise. */
export type TimeMap = readonly { out: number; src: number }[];

function sourceAt(map: TimeMap, t: number): number {
  let i = 0;
  while (i < map.length - 2 && (map[i + 1] as { out: number }).out <= t) i++;
  const a = map[i] as { out: number; src: number };
  const b = map[i + 1] ?? a;
  return b.out === a.out ? a.src : a.src + ((t - a.out) * (b.src - a.src)) / (b.out - a.out);
}

/**
 * Change the time of a recording along a map and keep its pitch: short pieces
 * overlap, each taken from where it fits the last one best (WSOLA, Verhelst and
 * Roelands 1993). `semitones` moves the pitch on top of it. All channels are
 * cut at the same places, so the sides stay together.
 */
export function warp(
  channels: readonly Float32Array[],
  rate: number,
  map: TimeMap,
  semitones = 0,
): Float32Array[] {
  const pitch = Math.pow(2, semitones / 12);
  // a whole sample, so that a stretch of a recording gives what all of it does
  const first = Math.round(Math.max(0, (map[0]?.src ?? 0) - 0.1) * rate) / rate;
  const last = (map[map.length - 1]?.src ?? 0) + 0.3;
  const src = channels.map((c) => {
    const cut = c.subarray(Math.round(first * rate), Math.min(c.length, Math.ceil(last * rate)));
    return pitch === 1 ? cut : resample(cut, pitch);
  });
  const inLen = src[0]?.length ?? 0;
  const seconds = map[map.length - 1]?.out ?? 0;
  const out = channels.map(() => new Float32Array(Math.ceil(seconds * rate)));
  const size = 2 * Math.round(0.032 * rate); // 64 ms, half of it shared with the next
  const hop = size / 2;
  const reach = Math.round(0.011 * rate);
  const w = hann(size);
  const guide = new Float32Array(inLen);
  for (const c of src)
    for (let i = 0; i < inLen; i++) guide[i] = (guide[i] as number) + (c[i] as number);
  let from = -1; // where the last piece was taken
  for (let at = -hop; at < (out[0]?.length ?? 0); at += hop) {
    const want =
      Math.round(((sourceAt(map, Math.max(0, at) / rate) - first) * rate) / pitch + 1e-6) +
      Math.min(0, at);
    let best = want;
    if (from >= 0 && Math.abs(from + hop - want) > 1) {
      // what would have followed the last piece is what the new one should resemble
      const like = from + hop;
      let top = -Infinity;
      for (let coarse = 1; coarse >= 0; coarse--) {
        const mid = coarse ? want : best;
        const span = coarse ? reach : 6;
        const by = coarse ? 6 : 1;
        for (let p = mid - span; p <= mid + span; p += by) {
          if (p < 0 || p + hop >= inLen || like + hop >= inLen) continue;
          let dot = 0;
          let power = 1e-9;
          for (let i = 0; i < hop; i += 5) {
            const x = guide[p + i] as number;
            dot += x * (guide[like + i] as number);
            power += x * x;
          }
          const score = dot / Math.sqrt(power);
          if (score > top) {
            top = score;
            best = p;
          }
        }
      }
    } else if (from >= 0) best = from + hop;
    for (let c = 0; c < src.length; c++) {
      const s = src[c] as Float32Array;
      const o = out[c] as Float32Array;
      for (let i = Math.max(0, -at); i < size && at + i < o.length; i++) {
        const x = s[best + i];
        if (x !== undefined) o[at + i] = (o[at + i] as number) + x * (w[i] as number);
      }
    }
    from = best;
  }
  return out;
}

/** One turn of a circle in so many steps: nobody hears a phase that was thrown more finely. */
const TURN = 1024;
const turns = Float32Array.from({ length: TURN * 1.25 }, (_, i) =>
  Math.sin((2 * Math.PI * i) / TURN),
);

/**
 * A moment held for as long as wanted: the colours of the sound stay and its
 * events melt into one cloud (after Paul Nasca's extreme stretch: long windows
 * whose phases are thrown).
 */
export function cloud(
  channels: readonly Float32Array[],
  rate: number,
  o: { from: number; to: number; seconds: number; semitones?: number; chance: () => number },
): Float32Array[] {
  const size = 1 << Math.round(Math.log2(rate * 0.37));
  const hop = size / 2;
  const w = Float32Array.from({ length: size }, (_, i) =>
    Math.pow(1 - Math.pow((2 * i) / size - 1, 2), 1.25),
  );
  const pitch = Math.pow(2, (o.semitones ?? 0) / 12);
  const total = Math.ceil(o.seconds * rate);
  const out = channels.map(() => new Float32Array(total));
  const re = new Float32Array(size);
  const im = new Float32Array(size);
  // the two sides go through one transform, one as its real part and one as its imaginary: they come apart again by symmetry
  for (let pair = 0; pair < channels.length; pair += 2) {
    const [l, r] = [channels[pair] as Float32Array, channels[pair + 1]];
    const [outL, outR] = [out[pair] as Float32Array, out[pair + 1]];
    for (let at = -hop; at < total; at += hop) {
      const mid = (o.from + (Math.max(0, at) / total) * (o.to - o.from)) * rate;
      for (let i = 0; i < size; i++) {
        const x = mid + (i - size / 2) * pitch;
        re[i] = between(l, x) * (w[i] as number);
        im[i] = r ? between(r, x) * (w[i] as number) : 0;
      }
      fft(re, im);
      re[0] = im[0] = re[hop] = im[hop] = 0;
      let dice = 1 + Math.floor(o.chance() * 0x7ffffffe); // thrown on from here for this window
      for (let k = 1; k < hop; k++) {
        const a = re[k] as number;
        const b = im[k] as number;
        const c = re[size - k] as number;
        const d = im[size - k] as number;
        dice ^= dice << 13;
        dice ^= dice >>> 17;
        dice ^= dice << 5;
        const one = dice & (TURN - 1);
        const two = (dice >>> 12) & (TURN - 1);
        const left = Math.sqrt((a + c) * (a + c) + (b - d) * (b - d)) / 2;
        const right = r ? Math.sqrt((b + d) * (b + d) + (c - a) * (c - a)) / 2 : 0;
        const lx = left * (turns[one + TURN / 4] as number);
        const ly = left * (turns[one] as number);
        const rx = right * (turns[two + TURN / 4] as number);
        const ry = right * (turns[two] as number);
        // conjugated, so that a forward transform goes back
        re[k] = lx - ry;
        im[k] = -(ly + rx);
        re[size - k] = lx + ry;
        im[size - k] = ly - rx;
      }
      fft(re, im);
      for (let i = Math.max(0, -at); i < size && at + i < total; i++) {
        const by = ((w[i] as number) * 0.9) / size;
        outL[at + i] = (outL[at + i] as number) + (re[i] as number) * by;
        if (outR) outR[at + i] = (outR[at + i] as number) - (im[i] as number) * by;
      }
    }
  }
  return out;
}

/** Bring the average loudness to `db` below full, without letting a peak through. */
export function even(channels: readonly Float32Array[], db = -20, ceiling = 0.89): number {
  let sum = 0;
  let peak = 0;
  let n = 0;
  for (const c of channels)
    for (const x of c) {
      sum += x * x;
      n++;
      if (Math.abs(x) > peak) peak = Math.abs(x);
    }
  const rms = Math.sqrt(sum / Math.max(1, n));
  if (!(rms > 1e-7)) return 1;
  const by = Math.min(Math.pow(10, db / 20) / rms, ceiling / peak);
  for (const c of channels) for (let i = 0; i < c.length; i++) c[i] = (c[i] as number) * by;
  return by;
}
