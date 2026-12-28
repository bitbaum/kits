/**
 * Fourier's transform for two channels at once: what `split` and `stretch` look
 * at a sound with. Written out for speed, since it runs while music plays.
 */
export type Table = {
  size: number;
  cos: Float32Array;
  sin: Float32Array;
  /** Where each value has to be put before it is turned. */
  order: Uint32Array;
  /** A bell from 0 over 1 to 0. */
  bell: Float32Array;
};
const tables = new Map<number, Table>();

/** What a size that is a power of four needs, made once. */
export function tableOf(size: number): Table {
  let t = tables.get(size);
  if (t) return t;
  t = {
    size,
    cos: new Float32Array(size),
    sin: new Float32Array(size),
    order: new Uint32Array(size),
    bell: new Float32Array(size),
  };
  const bits = Math.log2(size);
  for (let i = 0; i < size; i++) {
    const at = (2 * Math.PI * i) / size;
    t.cos[i] = Math.cos(at);
    t.sin[i] = -Math.sin(at);
    let r = 0;
    for (let b = 0; b < bits; b++) r |= ((i >> b) & 1) << (bits - 1 - b);
    t.order[i] = r;
    t.bell[i] = 0.5 - 0.5 * Math.cos(at);
  }
  tables.set(size, t);
  return t;
}

/**
 * The transform in place, of values that were put in at `order`. Two channels go
 * at once: one as the real part, the other as the imaginary one.
 */
export function turn(re: Float32Array, im: Float32Array, { cos, sin }: Table): void {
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
