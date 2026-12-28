/**
 * A record on a turntable: a recording in memory, what plays it at any speed
 * (`Stretcher`), and the hand that is laid on it.
 *
 * The recording comes in parts, in any order, and may be played before all of
 * them are here. Its drums can be laid beside it, part by part, and then they
 * and the rest of it have a loudness of their own. While a hand holds it, throws
 * it back, turns it round or lets it run down, it is heard at the speed at which
 * it moves, forwards or backwards, and as high or low as that makes it.
 *
 * No Web Audio in here: `record-worklet` runs it in a browser's sound thread,
 * and `createRecord` is what a page holds in its hand.
 */
import type { StretchOrder } from "./deck.js";
import { readAlong, Stretcher, type ReadSound } from "./stretch.js";

export { Stretcher, type ReadSound } from "./stretch.js";

/** What a hand, or the motor, does to a record. Places are seconds of the recording, speeds are as recorded at 1. */
export type HandOrder =
  /** A hand is on it, at this place. */
  | { hold: number }
  /** The hand has moved it there; it follows as a heavy thing does. */
  | { to: number }
  /** Let go: it runs at this speed until a moment of the clock. */
  | { go: number; until: number }
  /** Turned round: after it ran at `was` it runs by itself from there, backwards below nought, until a moment of the clock or its beginning. */
  | { run: number; from: number; was: number; until?: number }
  /** Thrown backwards from there; it slows down and is gone after so many seconds. */
  | { spin: number; from: number }
  /** The motor is switched off: it runs down within so many seconds and stops. */
  | { brake: number; from: number; speed: number }
  | { stop: true };

/** Where a record is while a hand or its own weight moves it; `end`: it ran backwards and is at its beginning. */
export type HandNow = { at: number; speed: number; end?: boolean };

/** What a page tells the record that plays in the sound thread. */
export type RecordOrder =
  | { layOut: number; size: number }
  | { part: number; channels: Float32Array[] }
  | { drums: number; channels: Int16Array[] | null }
  | { loud: { drums: number; music: number } }
  | { schedule: StretchOrder }
  | { hand: HandOrder }
  | { ask: number; from: number; count: number };

/** What it says back. */
export type RecordSays = { hand: HandNow } | { ask: number; channels: Float32Array[] };

/** So fast at most can a hand move a record, as times as fast as recorded. */
const FASTEST = 14;
/** How often a hand's record says where it is, in seconds. */
const TELLS = 0.03;

/** A recording in parts of `size` samples, and the drums in them, as far as they are here. */
type Reel = {
  size: number;
  parts: (Float32Array[] | null)[];
  beat: (Int16Array[] | null | undefined)[];
};

export class RecordPlayer {
  private reel: Reel = { size: 1, parts: [], beat: [] };
  private read: ReadSound = () => {};
  /** Loudness of the drums and of the rest: what it goes to, and at the beginning and the end of this moment. */
  private readonly aim = { drums: 1, music: 1 };
  private readonly was = { drums: 1, music: 1 };
  private readonly now = { drums: 1, music: 1 };
  private readonly stretcher: Stretcher;
  private readonly hand = {
    mode: "" as "" | "hold" | "go" | "run" | "spin" | "brake",
    at: 0,
    to: 0,
    speed: 0,
    gain: 0,
    begun: 0,
    long: 1,
    from: 1,
    until: 0,
    told: -1,
  };
  private places = new Float64Array(128);
  private gains = new Float32Array(128);
  private handL = new Float32Array(128);
  private handR = new Float32Array(128);

  constructor(
    private readonly rate: number,
    private readonly say: (m: RecordSays) => void = () => {},
  ) {
    this.stretcher = new Stretcher(rate, this.reads(this.reel));
    // what runs for the first time runs slowly: once through everything while nobody listens
    const [l, r] = [new Float32Array(128), new Float32Array(128)];
    this.stretcher.schedule({ output: 0, active: true, input: 0, rate: 1.1, semitones: 1 }, 0);
    for (let s = 0; s < 8192; s += 128) this.stretcher.play(s, l, r);
    this.stretcher.schedule({ output: 0, active: false, input: 0, rate: 1, semitones: 0 }, 0);
    this.stretcher.play(8192, l, r);
    for (let s = 8192; s < 16384; s += 128) this.stretcher.play(s, l, r);
  }

  /** What a page tells it; `clock` is the next sample. */
  tell(m: RecordOrder, clock: number): void {
    if ("layOut" in m) {
      const size = Math.max(1, m.size);
      const parts = Array.from({ length: Math.ceil(m.layOut / size) }, () => null);
      this.reel = { size, parts, beat: [] };
      this.read = this.reads(this.reel);
      // what still sounds of the one before ends with that one, not with a crack
      this.stretcher.put(this.read);
      this.hand.mode = "";
    } else if ("part" in m) {
      if (m.part < this.reel.parts.length) this.reel.parts[m.part] = m.channels;
    } else if ("drums" in m) this.reel.beat[m.drums] = m.channels;
    else if ("loud" in m) Object.assign(this.aim, m.loud);
    else if ("schedule" in m) this.stretcher.schedule(m.schedule, clock);
    else if ("hand" in m) this.takes(m.hand, clock);
    else {
      const channels = [new Float32Array(m.count), new Float32Array(m.count)];
      const [L, R] = channels as [Float32Array, Float32Array];
      copy(this.reel, m.from, m.count, L, R);
      this.say({ ask: m.ask, channels });
    }
  }

  /** The next `count` samples from the clock's `s` on, added to `L` and `R`. */
  play(s: number, L: Float32Array, R: Float32Array, count = L.length): void {
    const { aim, was, now } = this;
    const share = Math.min(1, count / (0.012 * this.rate));
    for (const k of ["drums", "music"] as const) {
      was[k] = now[k];
      now[k] += (aim[k] - now[k]) * share;
      if (Math.abs(aim[k] - now[k]) < 1e-3) now[k] = aim[k];
    }
    this.stretcher.play(s, L, R, count);
    this.turned(s, L, R, count);
  }

  /** Reads a recording as it is to be heard: the drums in it and the rest of it, each as loud as somebody wants it. */
  private reads(reel: Reel): ReadSound {
    const { was, now } = this;
    const { size, beat } = reel;
    return (from, count, L, R) => {
      copy(reel, from, count, L, R);
      if (was.drums === 1 && was.music === 1 && now.drums === 1 && now.music === 1) return;
      const end = from + count;
      for (let at = Math.max(0, from); at < end;) {
        const p = Math.floor(at / size);
        const to = Math.min(end, (p + 1) * size);
        const drums = beat[p];
        const left = drums?.[0];
        const right = drums?.[1] ?? left;
        const a = at - p * size;
        // where the drums are not taken out yet, everything is as loud as the rest is to be: a record that is
        // to give only its drums waits a moment, and never comes in whole
        for (let k = a, o = at - from; o < to - from; k++, o++) {
          const x = o / count;
          const music = was.music + (now.music - was.music) * x;
          const more = (was.drums + (now.drums - was.drums) * x - music) / 16384;
          L[o] = music * (L[o] as number) + more * ((left?.[k] as number | undefined) ?? 0);
          R[o] = music * (R[o] as number) + more * ((right?.[k] as number | undefined) ?? 0);
        }
        at = to;
      }
    };
  }

  private takes(o: HandOrder, clock: number) {
    const h = this.hand;
    h.begun = clock / this.rate;
    if ("hold" in o) Object.assign(h, { mode: "hold", at: o.hold, to: o.hold, speed: 0 });
    else if ("to" in o) h.to = o.to;
    else if ("go" in o) Object.assign(h, { mode: "go", from: o.go, until: o.until });
    else if ("run" in o)
      Object.assign(h, {
        mode: "run",
        at: o.from,
        speed: o.was,
        from: o.run,
        until: o.until ?? Infinity,
      });
    else if ("spin" in o) Object.assign(h, { mode: "spin", at: o.from, long: o.spin });
    else if ("brake" in o)
      Object.assign(h, { mode: "brake", at: o.from, long: o.brake, from: o.speed, speed: o.speed });
    else h.mode = "";
  }

  /** The record as a hand, or its own weight, moves it. */
  private turned(s: number, L: Float32Array, R: Float32Array, count: number) {
    const h = this.hand;
    if (!h.mode && h.gain < 1e-4) return;
    if (this.places.length < count) {
      this.places = new Float64Array(count);
      this.gains = new Float32Array(count);
      this.handL = new Float32Array(count);
      this.handR = new Float32Array(count);
    }
    const { rate, places, gains, handL, handR } = this;
    const dt = 1 / rate;
    let quick = 0;
    for (let k = 0; k < count; k++) {
      const t = (s + k) * dt;
      let want = 0;
      let loud = 1;
      if (h.mode === "hold") want = Math.max(-FASTEST, Math.min(FASTEST, (h.to - h.at) / 0.03));
      else if (h.mode === "go") {
        want = h.from;
        if (t >= h.until) h.mode = "";
      } else if (h.mode === "run") {
        want = h.from;
        if (t >= h.until) h.mode = "";
        else if (h.from < 0 && h.at <= 0) {
          h.mode = "";
          this.say({ hand: { at: 0, speed: 0, end: true } });
        }
      } else if (h.mode === "spin") {
        const p = (t - h.begun) / h.long;
        want = p < 0.06 ? 1 - p * 110 : -5.6 * Math.max(0, 1 - p) ** 1.6;
        loud = Math.min(1, Math.max(0, 1 - p) * 3);
        if (p >= 1) h.mode = "";
      } else if (h.mode === "brake") {
        const p = (t - h.begun) / h.long;
        want = h.from * Math.max(0, 1 - p);
        if (p >= 1) h.mode = "";
      }
      // a heavy thing that is turned round takes a moment for it, and that is heard
      h.speed +=
        (want - h.speed) * (h.mode === "hold" ? 0.0022 : h.mode === "run" ? 0.0004 : 0.004);
      h.at += h.speed * dt;
      const fast = Math.abs(h.speed);
      if (fast > quick) quick = fast;
      // one that stands still makes no sound, and one that is given back fades out under what goes on
      const on = h.mode ? loud * Math.min(1, fast * 6) : 0;
      h.gain += (on - h.gain) * 0.006;
      places[k] = h.at * rate;
      gains[k] = h.gain;
    }
    readAlong(this.read, places, count, quick, handL, handR);
    for (let k = 0; k < count; k++) {
      L[k] = (L[k] as number) + (gains[k] as number) * (handL[k] as number);
      R[k] = (R[k] as number) + (gains[k] as number) * (handR[k] as number);
    }
    const t = s * dt;
    if (h.mode && (t - h.told > TELLS || t < h.told)) {
      h.told = t;
      this.say({ hand: { at: h.at, speed: h.speed } });
    }
  }
}

/** What lies in the recording there, as it was recorded; silence where there is nothing, or nothing yet. */
function copy(
  { size, parts }: Reel,
  from: number,
  count: number,
  L: Float32Array,
  R: Float32Array,
) {
  const end = from + count;
  for (let at = from; at < end;) {
    const p = Math.floor(at / size);
    const to = Math.min(end, (p + 1) * size);
    const part = parts[p];
    const left = part?.[0];
    const a = at - p * size;
    const n = left ? Math.max(0, Math.min(to - at, left.length - a)) : 0;
    if (left && n) {
      L.set(left.subarray(a, a + n), at - from);
      R.set((part[1] ?? left).subarray(a, a + n), at - from);
    }
    L.fill(0, at - from + n, to - from);
    R.fill(0, at - from + n, to - from);
    at = to;
  }
}
