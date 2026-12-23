/**
 * One deck: a recording that is played the way a DJ plays one.
 *
 * It can start on a beat, jump by beats, hold a loop, come back to a cue, run a
 * little faster or slower without changing its pitch, and fall into step with
 * another deck. The sound is made by a "stretcher" (`StretchLike`): on a page
 * that is Signalsmith Stretch in an AudioWorklet, which plays a buffer at any
 * speed and pitch; in a test, a plain object. This file only decides what the
 * stretcher is told, and when.
 */
import {
  beatAt,
  inLoop,
  jump as jumpBy,
  loopAt,
  phaseShift,
  secondsAt,
  snap,
  syncRate,
  tempoAt,
  type Grid,
} from "./grid.js";

export type StretchOrder = {
  /** Audio-context time at which it takes effect; now when left out. */
  output?: number;
  active?: boolean;
  /** Seconds into the recording. */
  input?: number;
  rate?: number;
  semitones?: number;
  loopStart?: number;
  loopEnd?: number;
};
export type StretchLike = { schedule(o: StretchOrder): unknown };

export const HOT_CUES = 8;
/** As far as a recording is bent: slower than this or faster, it is no longer itself. */
export const SLOWEST = 0.75;
export const FASTEST = 1.5;
/** How much a held "slower" or "faster" bends the speed, to push a beat into place. */
const BEND = 0.04;
/** A deck is brought into step only if that bends it by no more than a fifth: further, and a blend in time is the wrong way from one to the other. */
export const SYNC_MOST = 0.2;

export type DeckNow = {
  loaded: boolean;
  playing: boolean;
  /** Seconds into the recording. */
  position: number;
  seconds: number;
  /** Where it is in beats, and the beat within the bar (0 is the one). */
  beat: number;
  /** The speed set, without a bend. */
  rate: number;
  /** Beats a minute as it sounds now; 0 without a grid. */
  bpm: number;
  /** Pitch stays when the speed changes. */
  keylock: boolean;
  /** Moved up or down, in semitones. */
  transpose: number;
  cue: number;
  hot: readonly (number | null)[];
  loop: { from: number; to: number; beats: number } | null;
  /** Jumps and cues land on beats. */
  quantize: boolean;
  synced: boolean;
};

export type DeckOptions = {
  stretch: StretchLike;
  /** The audio context's clock, in seconds. */
  now: () => number;
  /** How far ahead the stretcher wants to be told, in seconds (its latency). */
  ahead?: number;
  onChange?: () => void;
};

export type Deck = {
  state(): DeckNow;
  /** A new recording is on the stretcher: its length and, if it has one, its grid. */
  loaded(seconds: number, grid: Grid | null, at?: { cue?: number; hot?: (number | null)[] }): void;
  unload(): void;
  grid(): Grid | null;
  play(): void;
  pause(): void;
  toggle(): void;
  seek(seconds: number): void;
  /**
   * The cue button of a CD deck: while playing, back to the cue and stop. While
   * stopped elsewhere, the cue is put here. While stopped on the cue, it plays
   * for as long as the button is held.
   */
  cue(down: boolean): void;
  /** Jump to a hot cue; an empty one is put where the deck is. */
  hot(n: number): void;
  setHot(n: number, seconds?: number | null): void;
  /** A loop of so many beats from here, or out of the loop if there is one. */
  loop(beats?: number): void;
  loopScale(by: 0.5 | 2): void;
  jump(beats: number): void;
  setRate(rate: number): void;
  setKeylock(on: boolean): void;
  setTranspose(semitones: number): void;
  setQuantize(on: boolean): void;
  /** Push or hold back a little for as long as it is held. */
  bend(direction: -1 | 0 | 1): void;
  /** As fast as the other deck and on its beats (its ones too, with `bars`). False when it cannot. */
  sync(other: Deck, bars?: boolean): boolean;
  unsync(): void;
};

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export function createDeck(o: DeckOptions): Deck {
  const ahead = o.ahead ?? 0;
  let seconds = 0;
  let grid: Grid | null = null;
  let playing = false;
  let rate = 1;
  let bending = 0;
  let keylock = true;
  let transpose = 0;
  let quantize = true;
  let synced = false;
  let cuePoint = 0;
  let previewing = false;
  let hot: (number | null)[] = Array.from({ length: HOT_CUES }, () => null);
  let loop: DeckNow["loop"] = null;
  // where the recording was (anchor) at a moment of the clock (at): it runs on from there
  let anchor = 0;
  let at = 0;

  const speed = () => rate * (1 + bending * BEND);
  const semitones = () => transpose + (keylock ? 0 : 12 * Math.log2(speed()));
  function position(): number {
    if (!playing) return anchor;
    const run = anchor + Math.max(0, o.now() - at) * speed();
    return loop ? inLoop(run, loop) : Math.min(run, seconds);
  }
  /** Tell the stretcher everything as it is now, from `from` in the recording. */
  function tell(from = position()) {
    anchor = clamp(from, 0, seconds);
    at = o.now() + (playing ? ahead : 0);
    o.stretch.schedule({
      output: at,
      active: playing,
      input: anchor,
      rate: speed(),
      semitones: semitones(),
      loopStart: loop ? loop.from : 0,
      loopEnd: loop ? loop.to : 0,
    });
    o.onChange?.();
  }
  const land = (t: number) => (quantize && grid ? snap(grid, t) : t);

  const deck: Deck = {
    state() {
      const p = position();
      const beat = grid ? beatAt(grid, p) : 0;
      return {
        loaded: seconds > 0,
        playing,
        position: p,
        seconds,
        beat,
        rate,
        bpm: grid ? tempoAt(grid, p) * speed() : 0,
        keylock,
        transpose,
        cue: cuePoint,
        hot: hot.slice(),
        loop,
        quantize,
        synced,
      };
    },
    grid: () => grid,
    loaded(length, g, was) {
      seconds = length;
      grid = g;
      playing = false;
      previewing = false;
      loop = null;
      synced = false;
      bending = 0;
      // the cue waits on the first one of the piece: that is where one starts it from
      cuePoint = was?.cue ?? (g && g.beats.length ? secondsAt(g, g.downs[0] ?? 0) : 0);
      hot = Array.from({ length: HOT_CUES }, (_, i) => was?.hot?.[i] ?? null);
      tell(cuePoint);
    },
    unload() {
      seconds = 0;
      grid = null;
      playing = false;
      loop = null;
      synced = false;
      tell(0);
    },
    play() {
      if (!seconds || playing) return;
      const from = position() >= seconds - 0.05 ? cuePoint : position();
      playing = true;
      tell(from);
    },
    pause() {
      if (!playing) return;
      const p = position();
      playing = false;
      previewing = false;
      tell(p);
    },
    toggle() {
      if (playing) deck.pause();
      else deck.play();
    },
    seek(t) {
      if (seconds) tell(t);
    },
    cue(down) {
      if (!seconds) return;
      if (!down) {
        if (!previewing) return;
        previewing = false;
        playing = false;
        tell(cuePoint);
        return;
      }
      if (playing && !previewing) {
        playing = false;
        tell(cuePoint);
      } else if (Math.abs(position() - cuePoint) < 0.02) {
        previewing = true;
        playing = true;
        tell(cuePoint);
      } else {
        cuePoint = land(position());
        tell(cuePoint);
      }
    },
    hot(n) {
      if (!seconds || n < 0 || n >= HOT_CUES) return;
      const t = hot[n];
      if (t === null || t === undefined) deck.setHot(n);
      else {
        // out of a loop it does not lie in
        if (loop && (t < loop.from || t >= loop.to)) loop = null;
        tell(t);
      }
    },
    setHot(n, t) {
      if (n < 0 || n >= HOT_CUES) return;
      hot[n] = t === null ? null : land(t ?? position());
      o.onChange?.();
    },
    loop(beats) {
      if (!seconds) return;
      const p = position();
      if (loop && (beats === undefined || beats === loop.beats)) {
        loop = null;
        tell(p);
        return;
      }
      const n = beats ?? loop?.beats ?? 4;
      const l = grid ? loopAt(grid, p, n) : { from: p, to: p + n * 0.5 };
      if (l.to > seconds) return;
      loop = { ...l, beats: n };
      tell(p < l.from ? p : inLoop(p, l));
    },
    loopScale(by) {
      if (!loop) return;
      const n = clamp(loop.beats * by, 1 / 32, 64);
      const to = grid
        ? secondsAt(grid, beatAt(grid, loop.from) + n)
        : loop.from + (loop.to - loop.from) * by;
      if (to > seconds) return;
      const p = position();
      loop = { from: loop.from, to, beats: n };
      tell(inLoop(p, loop));
    },
    jump(beats) {
      if (!seconds) return;
      const p = position();
      const to = grid ? jumpBy(grid, p, beats) : p + beats * 0.5;
      if (loop && (to < loop.from || to >= loop.to)) loop = null;
      tell(clamp(to, 0, seconds));
    },
    setRate(r) {
      rate = clamp(r, SLOWEST, FASTEST);
      synced = false;
      tell();
    },
    setKeylock(on) {
      keylock = on;
      tell();
    },
    setTranspose(s) {
      transpose = clamp(Math.round(s), -12, 12);
      tell();
    },
    setQuantize(on) {
      quantize = on;
      o.onChange?.();
    },
    bend(direction) {
      if (bending === direction) return;
      const p = position();
      bending = direction;
      tell(p);
    },
    sync(other, bars = false) {
      const theirs = other.grid();
      const them = other.state();
      if (!grid || !theirs || !seconds || !them.loaded) return false;
      const p = position();
      const r = syncRate(tempoAt(grid, p), them.bpm, SYNC_MOST);
      if (r === null || r < SLOWEST || r > FASTEST) return false;
      rate = r;
      synced = true;
      // only a running deck gives beats to fall on; a waiting one starts on its own cue
      const by = them.playing
        ? phaseShift({ grid: theirs, seconds: them.position }, { grid, seconds: p }, bars)
        : 0;
      tell(p + by);
      return true;
    },
    unsync() {
      synced = false;
      o.onChange?.();
    },
  };
  return deck;
}
