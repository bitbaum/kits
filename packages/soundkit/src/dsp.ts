/**
 * The arithmetic of sound, without a browser: everything here takes and gives
 * plain arrays of samples, so it runs in a page, in a worker and in a test.
 */

/** In-place FFT of a power-of-two length. */
export function fft(re: Float32Array, im: Float32Array): void {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      const a = re[i] as number;
      re[i] = re[j] as number;
      re[j] = a;
      const b = im[i] as number;
      im[i] = im[j] as number;
      im[j] = b;
    }
  }
  const { cos, sin } = twiddles(n);
  for (let len = 2; len <= n; len <<= 1) {
    const half = len >> 1;
    const by = n / len;
    for (let i = 0; i < n; i += len)
      for (let k = 0, t = 0; k < half; k++, t += by) {
        const p = i + k;
        const q = p + half;
        const c = cos[t] as number;
        const s = sin[t] as number;
        const x = (re[q] as number) * c - (im[q] as number) * s;
        const y = (re[q] as number) * s + (im[q] as number) * c;
        re[q] = (re[p] as number) - x;
        im[q] = (im[p] as number) - y;
        re[p] = (re[p] as number) + x;
        im[p] = (im[p] as number) + y;
      }
  }
}

const tables = new Map<number, { cos: Float32Array; sin: Float32Array }>();
function twiddles(n: number) {
  let t = tables.get(n);
  if (!t) {
    t = { cos: new Float32Array(n / 2), sin: new Float32Array(n / 2) };
    for (let i = 0; i < n / 2; i++) {
      t.cos[i] = Math.cos((-2 * Math.PI * i) / n);
      t.sin[i] = Math.sin((-2 * Math.PI * i) / n);
    }
    tables.set(n, t);
  }
  return t;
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
  const first = Math.max(0, (map[0]?.src ?? 0) - 0.1);
  const last = (map[map.length - 1]?.src ?? 0) + 0.3;
  const src = channels.map((c) => {
    const cut = c.subarray(Math.floor(first * rate), Math.min(c.length, Math.ceil(last * rate)));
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
      Math.round(((sourceAt(map, Math.max(0, at) / rate) - first) * rate) / pitch) +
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
  return channels.map((c) => {
    const out = new Float32Array(total);
    const re = new Float32Array(size);
    const im = new Float32Array(size);
    for (let at = -hop; at < total; at += hop) {
      const mid = (o.from + (Math.max(0, at) / total) * (o.to - o.from)) * rate;
      for (let i = 0; i < size; i++) {
        re[i] = between(c, mid + (i - size / 2) * pitch) * (w[i] as number);
        im[i] = 0;
      }
      fft(re, im);
      for (let k = 0; k <= size / 2; k++) {
        const m = Math.hypot(re[k] as number, im[k] as number);
        const turn = o.chance() * 2 * Math.PI;
        const x = k === 0 || k === size / 2 ? 0 : m * Math.cos(turn);
        const y = k === 0 || k === size / 2 ? 0 : m * Math.sin(turn);
        re[k] = x;
        im[k] = -y; // conjugated, so a forward transform goes back
        if (k > 0 && k < size / 2) {
          re[size - k] = x;
          im[size - k] = y;
        }
      }
      fft(re, im);
      for (let i = 0; i < size; i++) {
        const t = at + i;
        if (t >= 0 && t < total)
          out[t] = (out[t] as number) + ((re[i] as number) / size) * (w[i] as number) * 0.9;
      }
    }
    return out;
  });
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
