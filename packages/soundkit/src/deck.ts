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
  barOf,
  beatAt,
  inLoop,
  jump as jumpBy,
  loopAt,
  phaseOff,
  phaseShift,
  secondsAt,
  snap,
  syncRate,
  tempoAt,
  timesOf,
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
/** As far as a deck goes when somebody asks for half the speed, or for twice as fast. */
const LEAST = 0.5;
const MOST = 2;
/** How much a held "slower" or "faster" bends the speed, to push a beat into place. */
const BEND = 0.04;
/** A deck is brought into step only if that bends it by no more than a fifth: further, and a blend in time is the wrong way from one to the other. */
export const SYNC_MOST = 0.2;
/** While it follows, how fast a deck makes up what it is off (its speed changed by this much for a whole beat), and at most. */
const CATCH_UP = 0.12;
const CATCH_MOST = 0.03;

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
  /** Where in the recording it is, or will be, at a moment of the clock. */
  positionAt(time: number): number;
  /** A new recording is on the stretcher: its length and, if it has one, its grid. */
  loaded(seconds: number, grid: Grid | null, at?: { cue?: number; hot?: (number | null)[] }): void;
  /** Its beats were found while it already plays (a file of somebody's own): nothing else changes. */
  regrid(grid: Grid | null): void;
  unload(): void;
  grid(): Grid | null;
  play(): void;
  /** Begin at a moment of the clock, from a second of the recording: how a deck comes in on the other one's beat. */
  start(o: { at: number; from?: number }): void;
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
  /**
   * Repeat a short piece for as long as it is held (`beats`), and let go (0):
   * then it goes on where it would have been, as if nothing had happened.
   */
  roll(beats: number): void;
  jump(beats: number): void;
  setRate(rate: number): void;
  setKeylock(on: boolean): void;
  setTranspose(semitones: number): void;
  setQuantize(on: boolean): void;
  /** Push or hold back a little for as long as it is held. */
  bend(direction: -1 | 0 | 1): void;
  /** Pull the record down like a hand on it: `by` times as fast, and lower by as much. 1 lets go. */
  drag(by: number): void;
  /** As fast as the other deck and on its beats (its ones too, with `bars`). False when it cannot. */
  sync(other: Deck, bars?: boolean): boolean;
  /**
   * Stay in step. Call it a few times a second while both play: the speed is
   * nudged by a hair wherever the beats drift apart, so nothing is heard of it.
   */
  follow(): void;
  /** How many beats it is off the deck it is in step with; null when it is with none. */
  off(): number | null;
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
  let dragged = 1;
  let keylock = true;
  let transpose = 0;
  let quantize = true;
  let synced = false;
  let cuePoint = 0;
  let previewing = false;
  let hot: (number | null)[] = Array.from({ length: HOT_CUES }, () => null);
  let loop: DeckNow["loop"] = null;
  let partner: { deck: Deck; bars: boolean; times: number } | null = null;
  let held: { at: number; from: number; speed: number } | null = null; // where it would be without the roll
  // A stretch of playing: where the recording is (anchor) at a moment of the clock (at), and how
  // it runs on from there. The stretcher is told a little ahead, so there is the stretch that is
  // heard now and, for that little while, the one that comes.
  type Run = { at: number; anchor: number; speed: number; playing: boolean; loop: DeckNow["loop"] };
  let run: Run = { at: 0, anchor: 0, speed: 1, playing: false, loop: null };
  let coming: Run | null = null;

  const speed = () => rate * (1 + bending * BEND) * dragged;
  const semitones = () => transpose + 12 * Math.log2(keylock ? dragged : speed());
  function positionAt(time: number): number {
    const r = coming && time >= coming.at ? coming : run;
    if (!r.playing) return r.anchor;
    const to = r.anchor + Math.max(0, time - r.at) * r.speed;
    return r.loop ? inLoop(to, r.loop) : Math.min(to, seconds);
  }
  const position = () => positionAt(o.now());
  /** The moment at which what is told now is heard. A start still to come is waited for. */
  const soon = () => {
    const at = o.now() + (playing ? ahead : 0);
    return coming && !run.playing && coming.playing ? Math.max(at, coming.at) : at;
  };
  /** Where it will be at that moment: what a change that keeps the place must start from. */
  const there = () => positionAt(soon());
  /** What was still to come and has come. */
  const settle = () => {
    if (!coming || o.now() < coming.at) return;
    run = coming;
    coming = null;
  };
  /** Tell the stretcher everything as it is now; it goes on from where it is, or from `from`. */
  function tell(from?: number, when?: number) {
    const now = o.now();
    settle();
    const at = when ?? soon();
    const anchor = clamp(from ?? positionAt(at), 0, seconds);
    const r: Run = { at, anchor, speed: speed(), playing, loop };
    if (at <= now) {
      run = r;
      coming = null;
    } else coming = r;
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
  /** `by` seconds on from `from`. Before the beginning there is nothing: then the same place one beat (or bar) on. */
  const within = (from: number, by: number, bars: boolean) => {
    const step = (bars && grid ? barOf(grid) : 1) * (60 / ((grid && tempoAt(grid, from)) || 120));
    let to = from + by;
    while (to < 0) to += step;
    return to;
  };
  const land = (t: number) => (quantize && grid ? snap(grid, t) : t);

  const deck: Deck = {
    positionAt,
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
      held = null;
      synced = false;
      partner = null;
      bending = 0;
      dragged = 1;
      rate = 1;
      transpose = 0;
      // the cue waits on the first one of the piece: that is where one starts it from
      cuePoint = was?.cue ?? (g && g.beats.length ? secondsAt(g, g.downs[0] ?? 0) : 0);
      hot = Array.from({ length: HOT_CUES }, (_, i) => was?.hot?.[i] ?? null);
      tell(cuePoint);
    },
    regrid(g) {
      grid = g;
      o.onChange?.();
    },
    unload() {
      seconds = 0;
      grid = null;
      playing = false;
      loop = null;
      synced = false;
      partner = null;
      tell(0);
    },
    play() {
      if (!seconds || playing) return;
      let from = position() >= seconds - 0.05 ? cuePoint : position();
      playing = true;
      // in step with a deck that runs: it starts on that one's beat, whenever the hand came down
      const with_ = partner?.deck.grid();
      if (partner && with_ && grid && partner.deck.state().playing) {
        const by = phaseShift(
          { grid: with_, seconds: partner.deck.positionAt(soon()) },
          { grid, seconds: from },
          partner.bars,
          partner.times,
        );
        from = within(from, by, partner.bars);
      }
      tell(from);
    },
    start({ at, from }) {
      if (!seconds) return;
      const place = clamp(from ?? position(), 0, seconds);
      if (playing) return tell(place);
      run = { at: o.now(), anchor: place, speed: speed(), playing: false, loop: null };
      coming = null;
      playing = true;
      tell(place, Math.max(at, o.now() + ahead));
    },
    pause() {
      if (!playing) return;
      playing = false;
      previewing = false;
      held = null;
      // one that was still waiting for its moment never begins
      if (coming && !run.playing) coming = null;
      tell();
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
      const p = there();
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
      const p = there();
      loop = { from: loop.from, to, beats: n };
      tell(inLoop(p, loop));
    },
    roll(beats) {
      if (!seconds) return;
      if (!beats) {
        if (!held) return;
        const h = held;
        held = null;
        loop = null;
        const at = soon();
        tell(playing ? h.from + (at - h.at) * h.speed : undefined);
        return;
      }
      const at = soon();
      const p = there();
      held ??= { at, from: p, speed: speed() };
      const g = grid;
      const from = g
        ? secondsAt(g, Math.floor((beatAt(g, p) + 0.1) / beats) * beats)
        : Math.max(0, p - beats * 0.5);
      const to = g ? secondsAt(g, beatAt(g, from) + beats) : from + beats * 0.5;
      if (to > seconds) return;
      loop = { from, to, beats };
      tell(inLoop(Math.max(p, from), loop));
    },
    jump(beats) {
      if (!seconds) return;
      const p = there();
      const to = grid ? jumpBy(grid, p, beats) : p + beats * 0.5;
      if (loop && (to < loop.from || to >= loop.to)) loop = null;
      tell(clamp(to, 0, seconds));
    },
    setRate(r) {
      rate = clamp(r, LEAST, MOST);
      synced = false;
      partner = null;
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
      const p = there();
      bending = direction;
      tell(p);
    },
    drag(by) {
      const to = clamp(by, 0.4, 1);
      if (to === dragged) return;
      const p = there();
      dragged = to;
      // let go: back onto the other one's beat, wherever that is by now
      const theirs = partner?.deck.grid();
      if (to === 1 && partner && theirs && grid && playing && partner.deck.state().playing) {
        const when = soon();
        const shift = phaseShift(
          { grid: theirs, seconds: partner.deck.positionAt(when) },
          { grid, seconds: p },
          false,
          partner.times,
        );
        return tell(within(p, shift, false));
      }
      tell(p);
    },
    sync(other, bars = false) {
      const theirs = other.grid();
      const them = other.state();
      if (!grid || !theirs || !seconds || !them.loaded) return false;
      const when = soon();
      const p = positionAt(when);
      const r = syncRate(tempoAt(grid, p), them.bpm, SYNC_MOST);
      if (r === null || r < SLOWEST || r > FASTEST) return false;
      rate = r;
      synced = true;
      const times = timesOf(tempoAt(grid, p) * r, them.bpm);
      partner = { deck: other, bars, times };
      // only two running decks have beats to bring together; a waiting one falls in when it starts
      const by =
        them.playing && playing
          ? phaseShift(
              { grid: theirs, seconds: other.positionAt(when) },
              { grid, seconds: p },
              bars,
              times,
            )
          : 0;
      tell(within(p, by, bars));
      return true;
    },
    off() {
      const theirs = partner?.deck.grid();
      if (!partner || !theirs || !grid || !playing || !partner.deck.state().playing) return null;
      const when = soon();
      return phaseOff(
        { grid: theirs, seconds: partner.deck.positionAt(when) },
        { grid, seconds: positionAt(when) },
        false,
        partner.times,
      );
    },
    follow() {
      settle();
      if (loop || bending || dragged !== 1 || !partner || !grid) return;
      const by = deck.off();
      // before it has begun there is nothing to correct
      if (by === null || (coming && !run.playing)) return;
      const them = partner.deck.state();
      const p = there();
      const own = tempoAt(grid, p);
      if (!own || !them.bpm || them.loop) return;
      const even = (them.bpm * partner.times) / own;
      if (even < LEAST || even > MOST) return;
      const to = even * (1 + clamp(by * CATCH_UP, -CATCH_MOST, CATCH_MOST));
      // a difference nobody could hear is left alone: every order costs the stretcher a seam
      if (Math.abs(to / rate - 1) < 0.0008) return;
      rate = to;
      tell();
    },
    unsync() {
      synced = false;
      partner = null;
      o.onChange?.();
    },
  };
  return deck;
}
