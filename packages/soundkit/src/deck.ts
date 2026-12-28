/**
 * One deck: a recording that is played the way a DJ plays one.
 *
 * It can start on a beat, jump by beats, hold a loop, come back to a cue, run a
 * little faster or slower without changing its pitch, and fall into step with
 * another deck. The sound is made by a "stretcher" (`StretchLike`): on a page
 * that is a record in an AudioWorklet (record-node.ts), which plays a recording
 * at any speed and pitch; in a test, a plain object. This file only decides what
 * the stretcher is told, and when.
 *
 * Two machines run in step once their speeds are equal. What a person played
 * hurries and lingers, and laid beside a machine it falls apart within a bar. So
 * it is drawn along: each of its next beats is told ahead, at the very speed
 * that lets it fall on one of the other deck's (`sync`, `follow`).
 */
import {
  barOf,
  beatAt,
  evened,
  inLoop,
  isEven,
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
/** And one whose pitch goes with its speed (no key lock) by no more than eight in a hundred, as far as a turntable's own slider goes: further, and it is another piece. */
export const SYNC_REAL = 0.08;
/** While it follows, how fast a deck makes up what it is off (its speed changed by this much for a whole beat), and at most. */
const CATCH_UP = 0.12;
const CATCH_MOST = 0.03;
/** One that is drawn along makes up what it is off by going so much faster or slower at most. */
const PULL = 0.08;
/** Its beats are told so many seconds ahead: a page nobody looks at is asked once a second. */
const FAR = 2.5;
/** What a person plays has a tempo over so many beats; over fewer it is how they shape a phrase. */
const PHRASE = 16;
/** So far off (in beats), and what was told is told anew. */
const OFF = 0.02;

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

/** What a deck can keep time with: another deck, or anything else that has beats and a place in them, like a drum machine. */
export type Leader = {
  grid(): Grid | null;
  positionAt(time: number): number;
  state(): Pick<DeckNow, "loaded" | "playing" | "bpm" | "loop">;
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
  /**
   * As fast as the other deck and on its beats (its ones too, with `bars`). False when it cannot, or when it
   * would have to run by more than `most` faster or slower: `SYNC_MOST` when left out, and `SYNC_REAL` without key
   * lock. Without key lock nobody is drawn along beat by beat either: that takes speed and pitch apart.
   */
  sync(other: Leader, bars?: boolean, most?: number): boolean;
  /** Is it held to somebody's own time, or is somebody's own time held to another: drawn along beat by beat? */
  drawn(): boolean;
  /**
   * Stay in step. Call it a few times a second while both play: the speed is
   * nudged by a hair wherever the beats drift apart, so nothing is heard of it,
   * and one that is drawn along is told its next beats.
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
  let partner: { deck: Leader; bars: boolean; times: number } | null = null;
  let held: { at: number; from: number; speed: number } | null = null; // where it would be without the roll
  // A stretch of playing: where the recording is (anchor) at a moment of the clock (at), and how
  // it runs on from there. The stretcher is told ahead, so there is the stretch that is heard now
  // and what comes after it; `until`: the moment at which the next one of a plan is to begin.
  type Run = {
    at: number;
    anchor: number;
    speed: number;
    playing: boolean;
    loop: DeckNow["loop"];
    until?: number;
  };
  let runs: [Run, ...Run[]] = [{ at: 0, anchor: 0, speed: 1, playing: false, loop: null }];

  /** Is one of the two a person's playing? Then its beats are brought to the other's one by one. */
  const drawn = () => !!partner && !!grid && !(isEven(grid) && isEven(partner.deck.grid()));
  /** Going round while it is drawn along: as long as so many of the other one's beats. */
  const round = (l: NonNullable<DeckNow["loop"]>) => {
    const bpm = partner?.deck.state().bpm;
    return partner && bpm
      ? clamp(((l.to - l.from) * bpm * partner.times) / (l.beats * 60), LEAST, MOST)
      : rate;
  };
  const speed = () => (loop && drawn() ? round(loop) : rate) * (1 + bending * BEND) * dragged;
  // who hurries and lingers must not sing higher and lower with it
  const semitones = (v = speed()) => transpose + 12 * Math.log2(keylock || drawn() ? dragged : v);
  function positionAt(time: number): number {
    let r = runs[0];
    for (const next of runs) if (next.at <= time) r = next;
    if (!r.playing) return r.anchor;
    const to = r.anchor + Math.max(0, time - r.at) * r.speed;
    return r.loop ? inLoop(to, r.loop) : Math.min(to, seconds);
  }
  const position = () => positionAt(o.now());
  /** Does it still wait for the moment it is to begin at? */
  const waits = () => !runs[0].playing && !!runs[1]?.playing;
  /** The moment at which what is told now is heard. A start still to come is waited for. */
  const soon = () => {
    const at = o.now() + (playing ? ahead : 0);
    return waits() ? Math.max(at, (runs[1] as Run).at) : at;
  };
  /** Where it will be at that moment: what a change that keeps the place must start from. */
  const there = () => positionAt(soon());
  /** What was still to come and has come. */
  const settle = () => {
    while (runs[1] && o.now() >= runs[1].at) runs.shift();
  };
  /** One stretch of playing: from its moment on it counts, and nothing that was told for later. */
  function order(r: Run) {
    if (r.at <= o.now()) runs = [r];
    else runs = [runs[0], ...runs.slice(1).filter((x) => x.at < r.at), r];
    o.stretch.schedule({
      output: r.at,
      active: r.playing,
      input: r.anchor,
      rate: r.speed,
      semitones: semitones(r.speed),
      loopStart: r.loop ? r.loop.from : 0,
      loopEnd: r.loop ? r.loop.to : 0,
    });
  }
  /** Tell the stretcher everything as it is now; it goes on from where it is, or from `from`. */
  function tell(from?: number, when?: number) {
    settle();
    const at = when ?? soon();
    const anchor = clamp(from ?? positionAt(at), 0, seconds);
    order({ at, anchor, speed: speed(), playing, loop });
    draw();
    o.onChange?.();
  }

  /** How many of its beats it is off the deck it keeps time with, at a moment of the clock: above 0 it is behind. */
  function offAt(time: number): number | null {
    const theirs = partner?.deck.grid();
    if (!partner || !theirs || !grid) return null;
    return phaseOff(
      { grid: evened(theirs), seconds: partner.deck.positionAt(time) },
      { grid: evened(grid), seconds: positionAt(time) },
      false,
      partner.times,
    );
  }
  /** Does the other one move at that moment, or does it still wait? */
  const moves = (other: Leader, time: number) =>
    other.state().playing && other.positionAt(time + 0.02) !== other.positionAt(time);
  /**
   * Drawn along: the next beats are told ahead, each to fall on one of the other
   * deck's. What is off is made up over the next few, too gently to be heard.
   */
  function draw() {
    const theirs = partner?.deck.grid();
    if (!partner || !grid || !theirs || !playing || loop || bending || dragged !== 1) return;
    if (!drawn()) return;
    const { deck: them, times } = partner;
    const mine = evened(grid);
    const their = evened(theirs);
    const first = soon();
    if (!moves(them, first)) return;
    /** Seconds from `time` until the other one has gone so many beats on. */
    const until = (time: number, beats: number): number => {
      const { bpm, loop: rounds } = them.state();
      if (isEven(theirs) || rounds) return (beats * 60) / bpm;
      const from = them.positionAt(time);
      const pace = (them.positionAt(time + 0.02) - from) / 0.02;
      return (secondsAt(their, beatAt(their, from) + beats) - from) / (pace || 1);
    };
    const told = runs[runs.length - 1]?.until ?? 0;
    // what was told holds, unless something has been moved since
    let at = told > first && Math.abs(offAt(first) ?? 0) < OFF ? told : first;
    const place = positionAt(first);
    const pace = (them.state().bpm * times) / tempoAt(mine, place, PHRASE);
    if (!(pace > LEAST && pace < MOST)) return;
    rate = pace;
    for (let n = 0; n < 32 && at < o.now() + FAR; n++) {
      const from = positionAt(at);
      if (from >= seconds - 0.05) return;
      const beat = beatAt(mine, from);
      const to = Math.floor(beat + 1.25); // the next one that is not too near to be met
      const way = secondsAt(mine, to) - from;
      const even = way / until(at, (to - beat) / times);
      const meets = way / Math.max(0.01, until(at, (to - beat - (offAt(at) ?? 0)) / times));
      const v = clamp(clamp(meets, even * (1 - PULL), even * (1 + PULL)), LEAST, MOST);
      const next = at + way / v;
      order({ at, anchor: from, speed: v, playing, loop: null, until: next });
      at = next;
    }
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
      const kept = drawn() && partner?.deck.state();
      return {
        loaded: seconds > 0,
        playing,
        position: p,
        seconds,
        beat,
        rate,
        bpm:
          kept && kept.bpm && partner
            ? kept.bpm * partner.times
            : grid
              ? tempoAt(evened(grid), p) * speed()
              : 0,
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
      if (partner && with_ && grid && moves(partner.deck, soon())) {
        const by = phaseShift(
          { grid: evened(with_), seconds: partner.deck.positionAt(soon()) },
          { grid: evened(grid), seconds: from },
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
      runs = [{ at: o.now(), anchor: place, speed: speed(), playing: false, loop: null }];
      playing = true;
      tell(place, Math.max(at, o.now() + ahead));
    },
    pause() {
      if (!playing) return;
      playing = false;
      previewing = false;
      held = null;
      // one that was still waiting for its moment never begins
      if (waits()) runs = [runs[0]];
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
      synced = false;
      partner = null;
      rate = clamp(r, LEAST, MOST);
      tell();
    },
    setKeylock(on) {
      // as a real record runs, nobody is drawn along beat by beat, nor held far from the speed it was recorded at
      if (!on && synced && (drawn() || Math.abs(rate - 1) > SYNC_REAL)) {
        synced = false;
        partner = null;
        rate = 1;
      }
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
      const when = soon();
      if (to === 1 && partner && theirs && grid && playing && moves(partner.deck, when)) {
        const shift = phaseShift(
          { grid: evened(theirs), seconds: partner.deck.positionAt(when) },
          { grid: evened(grid), seconds: p },
          false,
          partner.times,
        );
        return tell(within(p, shift, false));
      }
      tell(p);
    },
    sync(other, bars = false, most = keylock ? SYNC_MOST : SYNC_REAL) {
      const theirs = other.grid();
      const them = other.state();
      if (!grid || !theirs || !seconds || !them.loaded || !them.bpm) return false;
      const mine = evened(grid);
      const free = !isEven(grid) || !isEven(theirs);
      if (free && !keylock) return false;
      const when = soon();
      const p = positionAt(when);
      const own = tempoAt(mine, p, free ? PHRASE : undefined);
      const r = syncRate(own, them.bpm, most);
      if (r === null || r < SLOWEST || r > FASTEST) return false;
      const times = timesOf(own * r, them.bpm);
      const both = playing && moves(other, when);
      synced = true;
      partner = { deck: other, bars, times };
      // one that is to be drawn along by a deck that still waits plays on as it does, until that one begins
      if (free && playing && !both) {
        o.onChange?.();
        return true;
      }
      rate = r;
      // only two running decks have beats to bring together; a waiting one falls in when it starts
      const by = both
        ? phaseShift(
            { grid: evened(theirs), seconds: other.positionAt(when) },
            { grid: mine, seconds: p },
            bars,
            times,
          )
        : 0;
      tell(within(p, by, bars));
      return true;
    },
    drawn: () => drawn() && playing && moves((partner as { deck: Leader }).deck, soon()),
    off: () => (playing && partner?.deck.state().playing ? offAt(soon()) : null),
    follow() {
      settle();
      if (bending || dragged !== 1 || !partner || !grid) return;
      if (drawn()) {
        // going round it keeps the length of so many beats of the other one, whose tempo may have changed
        if (loop && playing && Math.abs(speed() / runs[0].speed - 1) > 0.0008) tell();
        return draw();
      }
      if (loop) return;
      const by = deck.off();
      // before it has begun there is nothing to correct
      if (by === null || waits()) return;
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
      const was = drawn() && playing;
      synced = false;
      partner = null;
      // it goes on at the tempo it was drawn along at, and by itself
      if (was) tell();
      else o.onChange?.();
    },
  };
  return deck;
}
