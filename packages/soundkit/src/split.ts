/**
 * The drums of a recording and the rest of it, apart.
 *
 * Draw a sound with time to the right and pitch upwards: a hit is an upright
 * line, a tone a level one. What stands out upright is the drums and what stays
 * level is the rest (after Derry Fitzgerald, "Harmonic/percussive separation
 * using median filtering", 2010). A long window hears the lows, where a bass
 * drum has to be told from a bass, a short one the highs, where one hat follows
 * the other closely.
 *
 * There is no model and nothing to fetch, and a laptop needs about a fortieth
 * of the time the music lasts. Where there are no drums, next to nothing is
 * taken. Plain arrays in and out, so it runs in a page, a worker and a test.
 */

/** Parts of a recording that are cut at multiples of so many samples from its beginning fit together without a seam. */
export const SPLIT_STEP = 4096;
/** So many samples before and after a part have to be there for it to come out as it does in the whole. */
export const SPLIT_REACH = 6 * SPLIT_STEP;
/** What is taken apart at a time, in samples: three seconds or so. More would only take more memory. */
export const SPLIT_PART = 32 * SPLIT_STEP;

type Range = {
  /** Up to this many Hz. */
  to: number;
  /** A tone is what was there for most of this long, in seconds. */
  time: number;
  /** A hit is as wide as this, in Hz; 0: whatever stands above the tones. */
  wide: number;
  /** A hit has to stand above the tones as well. */
  above?: boolean;
  /** How much a tone counts against a hit: above 1 the drums are cleaner, below it the rest is. */
  tone: number;
};
type Window = {
  size: number;
  /** So many windows lie over each moment. */
  over: 2 | 4;
  /** The tones are looked at in every so manieth of them: they change slowly. */
  thin: number;
  ranges: readonly Range[];
};
// found by trying, on pieces whose drums were known apart (scripts and numbers: README, "The drums apart")
const LONG: Window = {
  size: 4096,
  over: 4,
  thin: 1,
  ranges: [
    { to: 150, time: 0.45, wide: 0, tone: 1 },
    { to: 300, time: 0.3, wide: 120, above: true, tone: 1 },
    { to: Infinity, time: 0.25, wide: 600, tone: 1.5 },
  ],
};
const SHORT: Window = {
  size: 1024,
  over: 2,
  thin: 2,
  ranges: [
    { to: 7000, time: 0.7, wide: 1200, tone: 1.5 },
    { to: Infinity, time: 0.8, wide: 250, tone: 0.8 },
  ],
};
/** Where the long window hands over to the short one, in Hz, and over which share of that. */
const CROSS = 2600;
const SOFT = 0.12;

type Table = { cos: Float32Array; sin: Float32Array; order: Uint32Array; window: Float32Array };
const tables = new Map<number, Table>();
function tableOf(n: number): Table {
  let t = tables.get(n);
  if (t) return t;
  t = {
    cos: new Float32Array(n),
    sin: new Float32Array(n),
    order: new Uint32Array(n),
    window: new Float32Array(n),
  };
  const bits = Math.log2(n);
  for (let i = 0; i < n; i++) {
    const at = (2 * Math.PI * i) / n;
    t.cos[i] = Math.cos(at);
    t.sin[i] = -Math.sin(at);
    let r = 0;
    for (let b = 0; b < bits; b++) r |= ((i >> b) & 1) << (bits - 1 - b);
    t.order[i] = r;
    // on the way in and on the way out: together they make one
    t.window[i] = Math.sqrt(0.5 - 0.5 * Math.cos(at));
  }
  tables.set(n, t);
  return t;
}

/**
 * Fourier's transform in place, for a size that is a power of four and values
 * that were put in at `order`. Two channels go at once: one as the real part,
 * the other as the imaginary one.
 */
function turn(re: Float32Array, im: Float32Array, { cos, sin }: Table): void {
  const n = re.length;
  for (let q = 1; q < n; q *= 4) {
    const by = n / (4 * q);
    for (let k = 0, t = 0; k < q; k++, t += by) {
      const c1 = cos[t] as number;
      const s1 = sin[t] as number;
      const c2 = cos[2 * t] as number;
      const s2 = sin[2 * t] as number;
      const c3 = cos[3 * t] as number;
      const s3 = sin[3 * t] as number;
      for (let a = k; a < n; a += 4 * q) {
        const b = a + q;
        const c = b + q;
        const d = c + q;
        const br = (re[b] as number) * c2 - (im[b] as number) * s2;
        const bi = (re[b] as number) * s2 + (im[b] as number) * c2;
        const cr = (re[c] as number) * c1 - (im[c] as number) * s1;
        const ci = (re[c] as number) * s1 + (im[c] as number) * c1;
        const dr = (re[d] as number) * c3 - (im[d] as number) * s3;
        const di = (re[d] as number) * s3 + (im[d] as number) * c3;
        const pr = (re[a] as number) + br;
        const pi = (im[a] as number) + bi;
        const mr = (re[a] as number) - br;
        const mi = (im[a] as number) - bi;
        re[a] = pr + cr + dr;
        im[a] = pi + ci + di;
        re[c] = pr - cr - dr;
        im[c] = pi - ci - di;
        re[b] = mr + ci - di;
        im[b] = mi - cr + dr;
        re[d] = mr - ci + di;
        im[d] = mi + cr - dr;
      }
    }
  }
}

const sorted = new Float32Array(1024);
/**
 * The middle one of `len` neighbours (odd), for each of `from` to `to` in a
 * line of values `step` apart that begins at `base`; past `first` and `last`
 * the ends go on as they are.
 */
function middles(
  a: Float32Array,
  out: Float32Array,
  base: number,
  step: number,
  { from, to, first, last }: { from: number; to: number; first: number; last: number },
  len: number,
): void {
  const half = len >> 1;
  const at = (i: number) => a[base + (i < first ? first : i > last ? last : i) * step] as number;
  for (let n = 0; n < len; n++) {
    const v = at(from - half + n);
    let k = n;
    for (; k > 0 && (sorted[k - 1] as number) > v; k--) sorted[k] = sorted[k - 1] as number;
    sorted[k] = v;
  }
  for (let i = from; i < to; i++) {
    out[base + i * step] = sorted[half] as number;
    const gone = at(i - half);
    const v = at(i + half + 1);
    if (gone === v) continue;
    let k = 0;
    for (let hi = len - 1; k < hi;) {
      const mid = (k + hi) >> 1;
      if ((sorted[mid] as number) < gone) k = mid + 1;
      else hi = mid;
    }
    if (v > gone)
      for (; k < len - 1 && (sorted[k + 1] as number) < v; k++) sorted[k] = sorted[k + 1] as number;
    else for (; k > 0 && (sorted[k - 1] as number) > v; k--) sorted[k] = sorted[k - 1] as number;
    sorted[k] = v;
  }
}
const odd = (n: number) => Math.min(1023, 2 * Math.max(1, Math.round(n / 2)) + 1);

/** Adds the drums that one window hears in `L` and `R` to `outL` and `outR`. */
function hear(
  { size, over, thin, ranges }: Window,
  [L, R]: readonly [Float32Array, Float32Array],
  rate: number,
  [outL, outR]: readonly [Float32Array, Float32Array],
): void {
  const len = L.length;
  const table = tableOf(size);
  const { order } = table;
  const hop = size / over;
  const hz = rate / size;
  const high = size === SHORT.size;
  const lo = high ? Math.floor((CROSS * (1 - SOFT)) / hz) : 1;
  const hi = high ? size / 2 - 1 : Math.ceil((CROSS * (1 + SOFT)) / hz);
  const W = hi - lo + 1;
  const T = Math.ceil(len / hop) + 3;
  const re = new Float32Array(size);
  const im = new Float32Array(size);
  // two channels in one: a pitch of both lies at `f` and at `size - f`
  const real = new Float32Array(T * W * 2);
  const imag = new Float32Array(T * W * 2);
  const power = new Float32Array(T * W);
  for (let t = 0; t < T; t++) {
    const at = (t - over + 1) * hop;
    const first = Math.max(0, -at);
    const last = Math.max(first, Math.min(size, len - at));
    re.fill(0);
    im.fill(0);
    for (let i = first; i < last; i++) {
      const w = table.window[i] as number;
      const o = order[i] as number;
      re[o] = (L[at + i] as number) * w;
      im[o] = (R[at + i] as number) * w;
    }
    turn(re, im, table);
    for (let f = 0, i = t * W; f < W; f++, i++) {
      const a = re[lo + f] as number;
      const b = im[lo + f] as number;
      const c = re[size - lo - f] as number;
      const d = im[size - lo - f] as number;
      real[2 * i] = a;
      imag[2 * i] = b;
      real[2 * i + 1] = c;
      imag[2 * i + 1] = d;
      power[i] = (a * a + b * b + c * c + d * d) / 2;
    }
  }
  const Q = Math.ceil(T / thin);
  const few = thin > 1 ? new Float32Array(Q * W) : power;
  if (thin > 1)
    for (let q = 0; q < Q; q++) few.set(power.subarray(q * thin * W, q * thin * W + W), q * W);
  const slow = new Float32Array(Q * W);
  const hit = new Float32Array(T * W);
  let from = 0;
  for (const { to: top, time, wide, above, tone } of ranges) {
    const to = Math.min(W, Math.max(from, Math.round(top / hz) - lo));
    const long = odd((time * rate) / (hop * thin));
    for (let f = from; f < to; f++)
      middles(few, slow, f, W, { from: 0, to: Q, first: 0, last: Q - 1 }, long);
    if (wide) {
      const across = odd(wide / hz);
      const edge = across >> 1;
      const span = { from, to, first: Math.max(0, from - edge), last: Math.min(W, to + edge) - 1 };
      for (let t = 0; t < T; t++) middles(power, hit, t * W, 1, span, across);
    }
    for (let t = 0; t < T; t++) {
      const q = Math.floor(t / thin);
      const next = Math.min(Q - 1, q + 1);
      const part = t / thin - q;
      for (let f = from; f < to; f++) {
        const i = t * W + f;
        const level =
          (slow[q * W + f] as number) * (1 - part) + (slow[next * W + f] as number) * part;
        let drums = wide ? (hit[i] as number) : Infinity;
        if (!wide || above) {
          const x = Math.sqrt(power[i] as number) - Math.sqrt(level);
          drums = x > 0 ? Math.min(drums, x * x) : 0;
        }
        const place = ((lo + f) * hz) / CROSS - 1;
        const mine = Math.min(1, Math.max(0, 0.5 + (high ? place : -place) / (2 * SOFT)));
        const m = (mine * drums) / (drums + tone * tone * level + 1e-12);
        real[2 * i] = (real[2 * i] as number) * m;
        imag[2 * i] = (imag[2 * i] as number) * m;
        real[2 * i + 1] = (real[2 * i + 1] as number) * m;
        imag[2 * i + 1] = (imag[2 * i + 1] as number) * m;
      }
    }
    from = to;
  }
  for (let t = 0; t < T; t++) {
    re.fill(0);
    im.fill(0);
    // turned round the other way, forwards goes back
    for (let f = 0, i = t * W; f < W; f++, i++) {
      const a = order[lo + f] as number;
      const b = order[size - lo - f] as number;
      re[a] = real[2 * i] as number;
      im[a] = -(imag[2 * i] as number);
      re[b] = real[2 * i + 1] as number;
      im[b] = -(imag[2 * i + 1] as number);
    }
    turn(re, im, table);
    const at = (t - over + 1) * hop;
    for (let i = Math.max(0, -at); i < size && at + i < len; i++) {
      const w = (table.window[i] as number) / ((over / 2) * size);
      outL[at + i] = (outL[at + i] as number) + (re[i] as number) * w;
      outR[at + i] = (outR[at + i] as number) - (im[i] as number) * w;
    }
  }
}

/**
 * The drums in a recording, or in the part of it from sample `from` to `to`:
 * as many channels as it has (one or two), as long as the part. The rest is the
 * recording less this. For a part, let `channels` begin at a multiple of
 * `SPLIT_STEP` and reach `SPLIT_REACH` past both its ends, as far as there is
 * music: then the parts fit together as if it had been done in one.
 */
export function drumsOf(
  channels: readonly Float32Array[],
  rate: number,
  from = 0,
  to = channels[0]?.length ?? 0,
): Float32Array[] {
  const whole = channels[0]?.length ?? 0;
  const out = channels.slice(0, 2).map(() => new Float32Array(Math.max(0, to - from)));
  for (let at = from - (from % SPLIT_STEP); at < to; at += SPLIT_PART) {
    const a = Math.max(0, at - SPLIT_REACH);
    const z = Math.min(whole, at + SPLIT_PART + SPLIT_REACH);
    const L = (channels[0] as Float32Array).subarray(a, z);
    const R = (channels[1] ?? new Float32Array(z - a)).subarray(channels[1] ? a : 0, z);
    const pair = [new Float32Array(z - a), new Float32Array(z - a)] as const;
    for (const w of [LONG, SHORT]) hear(w, [L, R], rate, pair);
    out.forEach((o, c) => {
      const first = Math.max(at, from);
      const last = Math.min(at + SPLIT_PART, to);
      o.set((pair[c] as Float32Array).subarray(first - a, last - a), first - from);
    });
  }
  return out;
}

/**
 * Where to listen for the drums of a recording that is so many seconds long:
 * ten seconds from three places. The most that one of them has (`drumShare`) is
 * how much of the piece is drums, for many begin and end without.
 */
export const drumsAt = (seconds: number): [from: number, to: number][] =>
  [0.25, 0.5, 0.72].map((at) => [at * seconds, Math.min(seconds, at * seconds + 10)]);

/**
 * How much of an excerpt is drums, 0 to 1: in what is loud and in what is
 * bright, both at once. A plucked string has a hard edge and a bass drum may
 * not, but only drums have thump and hiss together.
 */
export function drumShare(channels: readonly Float32Array[], rate: number): number {
  const drums = drumsOf(channels, rate);
  let [thump, loud, hiss, bright] = [0, 0, 0, 0];
  drums.forEach((d, c) => {
    const x = channels[c] as Float32Array;
    for (let i = 1; i < x.length; i++) {
      const [now, was] = [x[i] as number, x[i - 1] as number];
      const [hit, before] = [d[i] as number, d[i - 1] as number];
      thump += hit * hit;
      loud += now * now;
      hiss += (hit - before) ** 2;
      bright += (now - was) ** 2;
    }
  });
  return loud && bright ? Math.min(1, Math.sqrt((thump / loud) * (hiss / bright))) : 0;
}
