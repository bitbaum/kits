/**
 * A recording at any speed and any pitch, and exactly as it was recorded where
 * nobody changed either.
 *
 * What is played is always one of two things. Where speed and pitch go together,
 * as on a record that is turned faster or slower, the samples themselves are
 * read, at another step: nothing is lost, and nothing is worked out. Where they
 * are to differ, the sound is taken apart into its pitches some forty times a
 * second and put together again at the new speed (a phase vocoder). A pitch has
 * to go on from where it was a moment ago, or it warbles, and all pitches of a
 * stroke have to come together, or it is smeared. So every pitch asks its
 * neighbours, the loud ones first, and what has only just begun asks them more
 * than its own past:
 *
 *   - across a gap nobody is asked: two tones of a chord have nothing to do with
 *     each other, and would pull each other out of tune;
 *   - what lies off the middle of what is looked at is moved along by as much as
 *     the whole is stretched, so a stroke falls on one spot however many looks
 *     it is seen in;
 *   - both channels are turned alike, so everybody stays where they sit.
 *
 * It reads from a recording that lies in memory, so it starts, jumps and loops
 * on the very sample, without waiting. No Web Audio in here: samples in, samples
 * out, in a worklet as in a test. How it was measured: README, "At any speed".
 */
import type { StretchOrder } from "./deck.js";
import { tableOf, turn } from "./fourier.js";

/** The recording: writes `count` samples from `from` on into both channels; nothing where there is none. */
export type ReadSound = (from: number, count: number, L: Float32Array, R: Float32Array) => void;

/** So many samples are looked at at a time, a tenth of a second or so. */
const SIZE = 4096;
/** And so many later again. */
const HOP = SIZE / 4;
const HALF = SIZE / 2;
/** Up to here a change of speed is heard as nothing at all when the pitch goes along: a tenth of a semitone. */
const UNHEARD = 0.006;
/** What is turned comes back to how it was recorded by so much at a time (in radians), once it may. */
const BACK = 0.1;
/** A place that is so near to where it plays is reached by going a little faster, not by a jump (seconds). */
const NEAR = 0.012;
/** A neighbour is asked across a dip in the sound that is at most so many times as deep as it is loud (in power). */
const GAP = 8;
/** So many windows lie over the first moment of a voice, besides the one that ends there. */
const BEGIN = 3;
/** Where in the window a sound lies is found out from so many pitches to each side. */
const AROUND = 2;

type Segment = {
  /** The sample of the clock from which on it counts. */
  s: number;
  active: boolean;
  /** Samples of the recording. */
  input: number;
  rate: number;
  semitones: number;
  /** What goes round; nothing when it does not end after it begins. */
  from: number;
  to: number;
  /** It goes on from where the part before it is by then. */
  on: boolean;
};

// ---- reading between the samples: a short, soft cut-off as wide as `TAPS`
const TAPS = 16;
const STEPS = 256;
const sieves = new Map<number, Float32Array>();
/** The weights for reading at `share` of the way between two samples; `step` above 1 keeps out what would fold back. */
function sieveOf(step: number): Float32Array {
  // a sixteenth of a semitone is one sieve
  const key = step <= 1 ? 0 : Math.ceil(Math.log2(step) * 24);
  let t = sieves.get(key);
  if (t) return t;
  const cut = 0.97 / 2 ** (key / 24);
  t = new Float32Array(TAPS * (STEPS + 1));
  for (let p = 0; p <= STEPS; p++) {
    let sum = 0;
    for (let k = 0; k < TAPS; k++) {
      const x = k - (TAPS / 2 - 1) - p / STEPS;
      const w = Math.cos((Math.PI * x) / TAPS) ** 2;
      const v = (x === 0 ? cut : Math.sin(Math.PI * cut * x) / (Math.PI * x)) * w;
      t[p * TAPS + k] = v;
      sum += v;
    }
    for (let k = 0; k < TAPS; k++) t[p * TAPS + k] = (t[p * TAPS + k] as number) / sum;
  }
  if (sieves.size > 64) sieves.clear();
  sieves.set(key, t);
  return t;
}

const roomL = new Float32Array(2 * SIZE + 4 * TAPS);
const roomR = new Float32Array(2 * SIZE + 4 * TAPS);
/** `count` samples from `at` on, `step` apart. */
function readAt(
  read: ReadSound,
  at: number,
  step: number,
  count: number,
  L: Float32Array,
  R: Float32Array,
  offset = 0,
): void {
  const first = Math.floor(at);
  if (step === 1 && at === first) {
    read(first, count, roomL, roomR);
    for (let i = 0; i < count; i++) {
      L[offset + i] = roomL[i] as number;
      R[offset + i] = roomR[i] as number;
    }
    return;
  }
  const from = first - TAPS / 2 + 1;
  read(from, Math.ceil((count - 1) * step) + TAPS + 2, roomL, roomR);
  const sieve = sieveOf(step);
  const start = at - from - (TAPS / 2 - 1);
  for (let i = 0; i < count; i++) between(sieve, start + i * step, L, R, offset + i);
}
/** What lies at `x` of what was read last, `TAPS` samples of it weighed; it goes to `o` of `L` and `R`. */
function between(sieve: Float32Array, x: number, L: Float32Array, R: Float32Array, o: number) {
  const n = Math.floor(x);
  const share = (x - n) * STEPS;
  const p = Math.floor(share);
  const f = share - p;
  let l = 0;
  let r = 0;
  for (let k = 0, a = p * TAPS; k < TAPS; k++, a++) {
    const w = (sieve[a] as number) * (1 - f) + (sieve[a + TAPS] as number) * f;
    l += w * (roomL[n + k] as number);
    r += w * (roomR[n + k] as number);
  }
  L[o] = l;
  R[o] = r;
}

/**
 * What lies at `count` places of the recording, wherever they are: the sound of a
 * record that is moved by hand. `quick`: the most that two of them lie apart.
 */
export function readAlong(
  read: ReadSound,
  places: Float64Array,
  count: number,
  quick: number,
  L: Float32Array,
  R: Float32Array,
): void {
  const sieve = sieveOf(Math.max(1, quick));
  for (let k = 0; k < count;) {
    // as many at once as there is room for
    let low = places[k] as number;
    let high = low;
    let to = k + 1;
    for (; to < count; to++) {
      const p = places[to] as number;
      if (Math.max(high, p) - Math.min(low, p) > SIZE) break;
      if (p < low) low = p;
      if (p > high) high = p;
    }
    const from = Math.floor(low) - TAPS / 2 + 1;
    read(from, Math.floor(high) - from + TAPS / 2 + 1, roomL, roomR);
    for (; k < to; k++) between(sieve, (places[k] as number) - from - (TAPS / 2 - 1), L, R, k);
  }
}

const table = tableOf(SIZE);
const { bell, order } = table;
/** The bell twice over, laid four times over itself, is one and a half. */
const WHOLE = 1.5;
const inL = new Float32Array(SIZE);
const inR = new Float32Array(SIZE);
const power = new Float32Array(HALF + 2);
/** How far away the other neighbours are that a pitch asks: tones lie closer together in the bass. */
const reaches = Uint8Array.from({ length: HALF + 1 }, (_, f) =>
  Math.round(2 + 3 * Math.min(1, Math.max(0, Math.log2((f + 1) / 10) / 3))),
);
/** What the last window says about each pitch: by how much it is to be turned, and how surely. */
const hx = new Float32Array(HALF + 1);
const hy = new Float32Array(HALF + 1);
/** How one pitch lags behind the next: where in the window its sound lies. */
const ux = new Float32Array(HALF + 1);
const uy = new Float32Array(HALF + 1);
/** By how much that has to change. */
const lags = new Float32Array(HALF + 1);
/** By how much each pitch was turned. */
const rx = new Float32Array(HALF + 1);
const ry = new Float32Array(HALF + 1);

/** Takes a window of the recording apart, its middle at `at`, `step` of its samples to one of ours. */
function look(read: ReadSound, at: number, step: number, re: Float32Array, im: Float32Array) {
  readAt(read, at - HALF * step, step, SIZE, inL, inR);
  for (let i = 0; i < SIZE; i++) {
    const w = bell[i] as number;
    const o = order[i] as number;
    re[o] = (inL[i] as number) * w;
    im[o] = (inR[i] as number) * w;
  }
  turn(re, im, table);
}

/** One reading of the recording. There are two while one place goes over into another. */
class Voice {
  on = false;
  /** What it plays: it ends with the recording it began with. */
  private read: ReadSound = () => {};
  /** Speed and pitch apart from each other; otherwise the samples as they are. */
  apart = false;
  /** How loud it is, what it goes to, and by how much a sample. */
  gain = 0;
  aim = 0;
  by = 0;
  /** Samples of the recording to one of ours: its pitch. */
  step = 1;
  /** In the recording: the next sample, or, taken apart, the middle of the last window. */
  at = 0;
  /** Where it should be: at `s0` of the clock at `p0` of the recording, and on from there at `rate`. */
  s0 = 0;
  p0 = 0;
  rate = 1;
  /** The sample of the clock at which the next hop begins, and what is left of this one. */
  hop = 0;
  left = 0;
  /** So many windows one after the other in which nothing was turned. */
  still = 0;
  /** So many of the first windows are still to be looked at, and whether it has sounded. */
  private fresh = 0;
  private begun = false;
  private readonly sumL = new Float32Array(SIZE);
  private readonly sumR = new Float32Array(SIZE);
  /** The last window as it was put out, as the recording has it, and as the recording has it a hop before the next. */
  private readonly outRe = new Float32Array(SIZE);
  private readonly outIm = new Float32Array(SIZE);
  private readonly re = new Float32Array(SIZE);
  private readonly im = new Float32Array(SIZE);
  private readonly wasRe = new Float32Array(SIZE);
  private readonly wasIm = new Float32Array(SIZE);

  begin(read: ReadSound, s: number, at: number, step: number, apart: boolean) {
    this.on = true;
    this.read = read;
    this.apart = apart;
    this.step = step;
    this.at = step === 1 ? Math.round(at) : at;
    this.still = 0;
    if (!apart) return;
    this.hop = s;
    this.left = 0;
    this.fresh = BEGIN;
    this.begun = false;
    // what the window before this one would still have given
    this.sumL.fill(0);
    this.sumR.fill(0);
    readAt(read, this.at, step, HOP, this.sumL, this.sumR);
    for (let i = 0; i < HOP; i++) {
      const w = (bell[HALF + HOP + i] as number) ** 2;
      this.sumL[i] = (this.sumL[i] as number) * w;
      this.sumR[i] = (this.sumR[i] as number) * w;
    }
    this.at -= HOP * step;
  }

  /** The next window: its middle at `at` of the recording, its sound from `offset` on in what is summed up. */
  private window(at: number, offset: number, first: boolean) {
    const { read, re, im, outRe, outIm, wasRe, wasIm, step } = this;
    const even = Math.abs(at - this.at - HOP * step) < 0.01;
    // so much closer to the middle, or further from it, does everything in the window lie when it is heard
    const bend = first ? 0 : (HOP * step) / (at - this.at) - 1;
    if (first) this.at = at;
    else {
      if (even) {
        // a hop before, the recording has what was looked at last
        wasRe.set(re);
        wasIm.set(im);
      } else look(read, at - HOP * step, step, wasRe, wasIm);
      this.at = at;
    }
    look(read, at, step, re, im);
    if (first) {
      outRe.set(re);
      outIm.set(im);
    } else this.still = this.follow(even, bend) ? 0 : this.still + 1;
    // and back into sound: the other way round, forwards goes back
    for (let f = 0; f < SIZE; f++) {
      const o = order[f] as number;
      inL[o] = outRe[f] as number;
      inR[o] = -(outIm[f] as number);
    }
    turn(inL, inR, table);
    for (let i = Math.max(0, -offset); i < SIZE && offset + i < SIZE; i++) {
      const w = (bell[i] as number) / SIZE;
      this.sumL[offset + i] = (this.sumL[offset + i] as number) + (inL[i] as number) * w;
      this.sumR[offset + i] = (this.sumR[offset + i] as number) - (inR[i] as number) * w;
    }
  }

  /**
   * Turns every pitch of this window so that it goes on from the last one. Two
   * channels lie in one transform: a pitch of both at `f` and at `SIZE - f`.
   * `bend`: everything in the window lies by so much further from its middle
   * when it is heard. True when anything had to be turned.
   */
  private follow(even: boolean, bend: number): boolean {
    const { re, im, outRe, outIm, wasRe, wasIm } = this;
    let top = 0;
    for (let f = 0; f <= HALF; f++) {
      const g = (SIZE - f) & (SIZE - 1);
      const a = re[f] as number;
      const b = im[f] as number;
      const c = re[g] as number;
      const d = im[g] as number;
      const p = a * a + b * b + c * c + d * d;
      power[f] = p;
      if (p > top) top = p;
      const ar = outRe[f] as number;
      const ai = outIm[f] as number;
      const br = wasRe[f] as number;
      const bi = wasIm[f] as number;
      const cr = outRe[g] as number;
      const ci = outIm[g] as number;
      const dr = wasRe[g] as number;
      const di = wasIm[g] as number;
      // it says as much as there is now and was before: nothing about what has just begun
      const before = br * br + bi * bi + dr * dr + di * di;
      const sure = p / (Math.max(p, before) + 1e-12);
      hx[f] = sure * (ar * br + ai * bi + cr * dr + ci * di);
      hy[f] = sure * (ai * br - ar * bi - ci * dr + cr * di);
      if (!f) continue;
      const h = (g + 1) & (SIZE - 1);
      const k = re[f - 1] as number;
      const l = im[f - 1] as number;
      const m = re[h] as number;
      const n = im[h] as number;
      // what lies in the middle of the window has half a turn from one pitch to the next
      ux[f] = -(a * k + b * l + c * m + d * n);
      uy[f] = -(b * k - a * l - d * m + c * n);
    }
    if (bend) {
      let x = 0;
      let y = 0;
      for (let f = 1; f <= HALF + AROUND; f++) {
        if (f <= HALF) {
          x += ux[f] as number;
          y += uy[f] as number;
        }
        const gone = f - 2 * AROUND - 1;
        if (gone > 0) {
          x -= ux[gone] as number;
          y -= uy[gone] as number;
        }
        if (f > AROUND) lags[f - AROUND] = Math.atan2(y, x) * bend;
      }
    } else lags.fill(0);
    // so far under the loudest there is nothing to be heard, nor to be asked
    const nothing = top * 1e-11;
    let turned = false;
    let cos = 1;
    let sin = 0;
    for (let f = 0; f <= HALF; f++) {
      let x = 0;
      let y = 0;
      const here = power[f] as number;
      if (here <= nothing) {
        const g = (SIZE - f) & (SIZE - 1);
        outRe[f] = re[f] as number;
        outIm[f] = im[f] as number;
        outRe[g] = re[g] as number;
        outIm[g] = im[g] as number;
        rx[f] = cos;
        ry[f] = sin;
        continue;
      }
      const far = reaches[f] as number;
      if (f) {
        // the one below, as it was turned just now
        const lag = lags[f] as number;
        const w = power[f - 1] as number;
        x = w * (cos - sin * lag);
        y = w * (sin + cos * lag);
      }
      if (f >= far) {
        const w = power[f - far] as number;
        let dip = w;
        for (let j = f - far + 1; j < f; j++)
          if ((power[j] as number) < dip) dip = power[j] as number;
        const lag = (lags[f] as number) * far;
        const much = Math.min(w, GAP * dip);
        const c = rx[f - far] as number;
        const s = ry[f - far] as number;
        x += much * (c - s * lag);
        y += much * (s + c * lag);
      }
      if (f < HALF) {
        // the one above, as the last window has it
        const lag = lags[f + 1] as number;
        const c = hx[f + 1] as number;
        const s = hy[f + 1] as number;
        x += c + s * lag;
        y += s - c * lag;
      }
      if (f + far <= HALF) {
        const w = power[f + far] as number;
        let dip = w;
        for (let j = f + 1; j < f + far; j++)
          if ((power[j] as number) < dip) dip = power[j] as number;
        const lag = (lags[f + far] as number) * far;
        const much = w > 0 ? Math.min(1, (GAP * dip) / w) : 0;
        const c = hx[f + far] as number;
        const s = hy[f + far] as number;
        x += much * (c + s * lag);
        y += much * (s - c * lag);
      }
      const long = Math.sqrt(x * x + y * y);
      if (long > 1e-12) {
        cos = x / long;
        sin = y / long;
      }
      if (even && (sin !== 0 || cos < 0)) {
        // nobody asks for another speed now: back to how it was recorded, too slowly to be heard
        const angle = Math.atan2(sin, cos);
        const next = Math.abs(angle) <= BACK ? 0 : angle - Math.sign(angle) * BACK;
        cos = Math.cos(next);
        sin = Math.sin(next);
      }
      rx[f] = cos;
      ry[f] = sin;
      if (sin !== 0 || cos < 0) turned = true;
      const g = (SIZE - f) & (SIZE - 1);
      const a = re[f] as number;
      const b = im[f] as number;
      outRe[f] = a * cos - b * sin;
      outIm[f] = b * cos + a * sin;
      if (g === f) continue;
      const c = re[g] as number;
      const d = im[g] as number;
      outRe[g] = c * cos + d * sin;
      outIm[g] = d * cos - c * sin;
    }
    return turned;
  }

  /** Where the next window lies: where it should be, but never at much more or less than the speed of the recording. */
  private place(s: number, whole: Stretcher): number {
    const run = HOP * this.step;
    const even = this.at + run;
    const off = whole.where(this, s) - even;
    if (Math.abs(off) < 0.5) return even;
    const at = even + Math.max(-0.6 * run, Math.min(run, off));
    // on a whole sample there is nothing to work out, and nobody hears where a window lies
    return this.step === 1 ? Math.round(at) : at;
  }
  /** One of the windows it begins with; false when all of them are there. */
  prepare(whole: Stretcher): boolean {
    if (!this.fresh) return false;
    const k = BEGIN - this.fresh;
    this.window(this.place(this.hop + k * HOP, whole), k * HOP - HALF, k === 0);
    this.fresh--;
    return true;
  }
  /** The next hop: the last window that lies over it is looked at, and what the ones before gave moves up. */
  private next(whole: Stretcher) {
    const s = this.hop;
    if (this.begun) {
      this.sumL.copyWithin(0, HOP);
      this.sumR.copyWithin(0, HOP);
      this.sumL.fill(0, SIZE - HOP);
      this.sumR.fill(0, SIZE - HOP);
      this.window(this.place(s + HALF, whole), 0, false);
    } else while (this.prepare(whole));
    this.begun = true;
    this.hop = s + HOP;
    this.left = HOP;
  }

  /** The next `count` samples, added to `L` and `R` from `offset` on. */
  play(whole: Stretcher, L: Float32Array, R: Float32Array, offset: number, count: number) {
    for (let done = 0; done < count && this.on;) {
      let n = count - done;
      let l = outL;
      let r = outR;
      let first = 0;
      let scale = 1;
      if (this.apart) {
        if (!this.left) this.next(whole);
        n = Math.min(n, this.left);
        l = this.sumL;
        r = this.sumR;
        first = HOP - this.left;
        scale = 1 / WHOLE;
        this.left -= n;
      } else {
        readAt(this.read, this.at, this.step, n, outL, outR);
        this.at += n * this.step;
      }
      for (let i = 0; i < n; i++) {
        if (this.gain !== this.aim) {
          const g = this.gain + this.by;
          this.gain = this.by > 0 === g < this.aim ? g : this.aim;
        }
        const g = this.gain * scale;
        const o = offset + done + i;
        L[o] = (L[o] as number) + g * (l[first + i] as number);
        R[o] = (R[o] as number) + g * (r[first + i] as number);
      }
      done += n;
      if (!this.gain && !this.aim) this.on = false;
    }
  }
  /** Louder or softer, all the way in so many samples. */
  fade(to: number, over: number) {
    this.aim = to;
    this.by = to === this.gain ? 0 : (to > this.gain ? 1 : -1) / Math.max(1, over);
  }
}
const outL = new Float32Array(SIZE);
const outR = new Float32Array(SIZE);

/** Plays what `read` gives, at the speed and the pitch it is told, `rate` samples a second. */
export class Stretcher {
  private plan: Segment[] = [
    { s: 0, active: false, input: 0, rate: 1, semitones: 0, from: 0, to: 0, on: false },
  ];
  private readonly voices = Array.from({ length: 5 }, () => new Voice());
  private main: Voice | null = null;
  /** The voice that a part of the plan will begin with, looked at while there is time. */
  private ready: { voice: Voice; part: Segment } | null = null;
  constructor(
    readonly rate: number,
    private read: ReadSound,
  ) {}
  /** Another recording lies there from now on; what still sounds of the one before ends with that. */
  put(read: ReadSound): void {
    this.read = read;
    this.drop();
  }

  /**
   * What is to happen from a moment of the clock on (`output`, in seconds; now
   * when left out), and what was planned for later no longer does. What is not
   * said stays as it is. `now` is the clock's next sample.
   */
  schedule(o: StretchOrder, now: number): void {
    const s = Math.max(0, o.output === undefined ? now : Math.round(o.output * this.rate));
    let last = this.plan[this.plan.length - 1] as Segment;
    while (this.plan.length > 1 && last.s >= s) {
      this.plan.pop();
      last = this.plan[this.plan.length - 1] as Segment;
    }
    const at = o.input === undefined ? lineOf(last, s) : o.input * this.rate;
    const next: Segment = {
      s,
      active: o.active ?? last.active,
      input: at,
      rate: o.rate ?? last.rate,
      semitones: o.semitones ?? last.semitones,
      from: (o.loopStart ?? last.from / this.rate) * this.rate,
      to: (o.loopEnd ?? last.to / this.rate) * this.rate,
      on: false,
    };
    next.on =
      last.active && next.active && Math.abs(lineOf(last, s) - at) < NEAR * this.rate * next.rate;
    this.plan.push(next);
  }
  /** Where in the recording it is at a sample of the clock, in seconds. */
  at(s: number): number {
    let g = this.plan[0] as Segment;
    for (const next of this.plan) if (next.s <= s) g = next;
    return lineOf(g, s) / this.rate;
  }

  /** Where a voice should be in the recording at a sample of the clock that has not come yet. */
  where(v: Voice, s: number): number {
    let { s0, p0, rate } = v;
    if (v === this.main)
      for (let k = 1; k < this.plan.length; k++) {
        const g = this.plan[k] as Segment;
        if (!g.on || g.s > s || g.semitones !== (this.plan[0] as Segment).semitones) break;
        s0 = g.s;
        p0 = g.input;
        rate = g.rate;
      }
    return p0 + (s - s0) * rate;
  }

  /** The next `count` samples from the clock's `s` on, added to `L` and `R`. */
  play(s: number, L: Float32Array, R: Float32Array, count = L.length): void {
    const { plan } = this;
    for (let done = 0; done < count;) {
      const now = s + done;
      while (plan.length > 1 && (plan[1] as Segment).s <= now) {
        plan.shift();
        this.take(plan[0] as Segment, now);
      }
      const g = plan[0] as Segment;
      const { main } = this;
      let n = count - done;
      if (plan.length > 1) n = Math.min(n, (plan[1] as Segment).s - now);
      if (main && g.to > g.from) {
        // the end of what goes round
        const p = main.p0 + (now - main.s0) * main.rate;
        const left = Math.ceil((g.to - p) / main.rate - 1e-6);
        if (left <= 0) {
          this.start(g, now, g.from + ((p - g.from) % (g.to - g.from)), 0.002, 0.008);
          continue;
        }
        n = Math.min(n, left);
      }
      if (main?.apart) {
        // everything is as it was recorded again: then the samples themselves
        if (!main.left && main.still > 3 && natural(g))
          this.start(g, now, main.at - HOP * main.step, 0.004, 0.004);
        else n = Math.min(n, main.left || HOP);
      } else if (main && !natural(g)) this.start(g, now, main.at, 0.02, 0.02);
      for (const v of this.voices) if (v.on && v !== this.ready?.voice) v.play(this, L, R, done, n);
      done += n;
    }
    this.prepare(s + count);
  }
  /** A start that is to come and has to be worked out is, a window at a time. */
  private prepare(now: number) {
    const { main } = this;
    const next = this.plan[1];
    if (this.ready?.part !== next) this.drop();
    if (!next?.active || natural(next) || (next.on && main?.apart)) return;
    if (!this.ready) {
      const voice = this.free();
      this.ready = { voice, part: next };
      const at = next.on && main ? main.at + (next.s - now) * main.step : next.input;
      this.lay(voice, next, next.s, at);
    }
    this.ready.voice.prepare(this);
  }
  /** What was looked at for later is not wanted any more. */
  private drop() {
    if (this.ready) this.ready.voice.on = false;
    this.ready = null;
  }
  /** A voice nobody hears, or the one that is heard least. */
  private free(): Voice {
    let v = this.voices[0] as Voice;
    for (const x of this.voices) if (!x.on || (v.on && x.gain < v.gain)) v = x;
    return v;
  }
  /** A voice is laid onto `at` of the recording. */
  private lay(v: Voice, g: Segment, now: number, at: number) {
    const near = Math.abs(at - lineOf(g, now)) < 0.0015 * this.rate;
    const plain = natural(g) && near;
    v.gain = 0;
    v.begin(this.read, now, at, plain ? g.rate : pitchOf(g), !plain);
    v.s0 = now;
    v.p0 = lineOf(g, now);
    v.rate = g.rate;
  }

  /** From here on another part of the plan counts. */
  private take(g: Segment, now: number) {
    const { main } = this;
    if (!g.active) {
      for (const v of this.voices) if (v.on) v.fade(0, 0.008 * this.rate);
      this.main = null;
      return;
    }
    const at = lineOf(g, now);
    if (!main || !g.on) return this.start(g, now, at, 0.002, 0.008);
    main.s0 = now;
    main.p0 = at;
    main.rate = g.rate;
    if (main.apart) {
      if (Math.abs(main.step - pitchOf(g)) > 1e-6) this.start(g, now, at, 0.02, 0.02);
    } else if (natural(g) && Math.abs(main.at - at) < 0.0015 * this.rate) main.step = g.rate;
    else this.start(g, now, main.at, 0.02, 0.02);
  }
  /** Another voice, from `at` of the recording on; the ones that sound go. */
  private start(g: Segment, now: number, at: number, comes: number, goes: number) {
    let v: Voice;
    if (this.ready?.part === g && g.s === now) v = this.ready.voice;
    else this.lay((v = this.free()), g, now, at);
    this.ready = null;
    for (const x of this.voices) if (x !== v && x.on) x.fade(0, goes * this.rate);
    v.fade(1, comes * this.rate);
    this.main = v;
  }
}

const pitchOf = (g: Segment) => (g.semitones ? 2 ** (g.semitones / 12) : 1);
/** Speed and pitch belong together, as on a record that is simply turned faster, or nearly so. */
const natural = (g: Segment) => Math.abs(g.rate / pitchOf(g) - 1) <= UNHEARD;
/** Where in the recording a part of the plan is at a sample of the clock. */
function lineOf(g: Segment, s: number): number {
  if (!g.active) return g.input;
  const at = g.input + (s - g.s) * g.rate;
  return g.to > g.from && at >= g.to ? g.from + ((at - g.from) % (g.to - g.from)) : at;
}
