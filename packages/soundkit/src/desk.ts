/**
 * The desk: two decks, a channel for each, the fader between them, and one
 * door (`move`) through which every hand plays it: keys, a MIDI controller, a
 * pointer on the screen. It also plays the move a DJ makes most, going over
 * from one deck to the other in time, by itself (`go`), and it can write down
 * everything that is done on it, so a set can be heard again or made into a
 * file later.
 *
 * What is heard of a deck is four layers, and none overwrites another: where
 * the hand left the knobs, what a pad lays over them while it is on (`pads`),
 * what was changed so that two pieces fit (`fit`), and what a going-over does
 * while it lasts. Take one away and the others are as they were.
 *
 * Nothing here makes sound: decks and channels are handed in.
 */
import { CONTROLS, type Control, type ControlMove, type DeckControl } from "./controls.js";
import { SYNC_MOST, type Deck } from "./deck.js";
import { AS_IT_IS, type Made } from "./fit.js";
import { barOf, evened, isEven, keepsTime, nextBar, syncRate, tempoAt, type Grid } from "./grid.js";
import { equalPower } from "./mix.js";
import { MOTIONS, type Strip } from "./mixer.js";
import type { Climb } from "./riser.js";
import { createPads, PADS, TAP, type Held, type Pad, type Pads } from "./pads.js";

/**
 * How one goes over to the other deck. `blend` takes the best slow way there is:
 * the basses swapped when both have a beat, else a fade; and where the two
 * must not be heard at once (`GoHow.apart`), one after the other. `spin` throws
 * the old record backwards and drops the new one on the next bar; `rise` builds
 * the old one up for a few bars, and the new one drops where it breaks loose.
 * `stems`: the drums change hands on the bar and the music half way, so there
 * are never two drummers and never two harmonies. `chase`: for two bars it is
 * the one on this beat and the other on the next, until only the new one is
 * left. `brake`: the old one runs down like a record whose power is cut, and
 * the new one begins in the silence after it.
 */
export const WAYS_OVER = [
  "blend",
  "fade",
  "bass",
  "filter",
  "echo",
  "cut",
  "spin",
  "rise",
  "stems",
  "chase",
  "brake",
] as const;
export type WayOver = (typeof WAYS_OVER)[number];

export type DeskEvent =
  { t: number; control: Control; value: number } | { t: number; deck: 0 | 1; load: string };

export type Going = {
  to: 0 | 1;
  /** `join`: only as far as the middle, where both are heard. */
  style: WayOver | "join";
  bars: number;
  seconds: number;
  progress: number;
  /** Seconds until it begins: it waits for the bar. */
  startsIn: number;
};

/** A record that builds up: which, how far (0 to 1), and the moment of the clock at which it breaks loose. */
export type Building = { deck: 0 | 1; progress: number; at: number };

/** How long it takes in bars, or in seconds; `every`: seconds to a beat to build up in, where the old record keeps none. */
export type GoHow = {
  bars?: number;
  seconds?: number;
  style?: WayOver;
  /** The second of the recording at which the new one begins. */
  from?: number;
  every?: number;
  /** They would be noise at once (`Fit.comes` is `after`): the old one has gone when the new one begins. */
  apart?: boolean;
};

export type DeskNow = {
  /** Every fader, knob and switch by its name: where it stands. */
  values: Readonly<Record<string, number>>;
  going: Going | null;
  building: Building | null;
  /** What is turned on both decks beyond where the knobs stand, so that both have room (`fit`, `swapBass`, `swapDrums`). */
  made: readonly [Made, Made];
  recording: boolean;
  /** Beats a jump takes, and a new loop holds. */
  jumpBeats: number;
  loopBeats: number;
};

export type DeskOptions = {
  decks: readonly [Deck, Deck];
  strips: readonly [Strip, Strip];
  /** The audio clock, in seconds. */
  now: () => number;
  /** The loudness of everything, 0–1. */
  master?: (v: number) => void;
  /** "auto" and "record" are the page's to do: it is told. */
  onAsk?: (what: "auto" | "record", on: boolean) => void;
  /** Make the sound of a record thrown backwards, from where the deck is, over so many seconds. */
  onSpin?: (deck: 0 | 1, seconds: number) => void;
  /** One has gone over: the other deck has stopped and is free. */
  onOver?: (to: 0 | 1) => void;
  /** Something builds up: make what is heard over it (`createRiser`). `null`: it was called off. */
  onRise?: (c: Climb | null) => void;
  /** How loud the drums in a deck's recording are to be, and everything else in it, 0 to 1 (split.ts). Said whenever it changes. */
  onApart?: (deck: 0 | 1, loud: { drums: number; music: number }) => void;
  onChange?: () => void;
};

export type Desk = {
  /** Everything stands still (all of it was paused): a going-over waits where it is. */
  hold(): void;
  /** On again: what waited goes on from where it was. It does so by itself as soon as a record plays. */
  release(): void;
  state(): DeskNow;
  value(control: Control): number;
  /** Anything a hand does. `set` on a hot cue puts it where the deck is. */
  move(m: ControlMove & { set?: boolean }): void;
  /** Put a fader or knob somewhere, or a switch on (1) or off (0). */
  set(control: Control, value: number): void;
  /** Go over to a deck in time. False if there is nothing on it to go to. `from`: the second it begins at, if it is not playing yet. */
  go(to: 0 | 1, how?: GoHow): boolean;
  /** Bring a waiting deck in beside the one that plays, on its next bar, and stay in the middle. */
  join(to: 0 | 1, how?: { seconds?: number; from?: number }): boolean;
  /**
   * More and more on a deck for so many bars, then a beat of silence, and on the
   * bar everything is back. Gives the moment of the clock that happens, or 0.
   * `every`: seconds to a beat for a record that keeps none itself. Called while
   * it builds up, with 0 bars, it calls it off.
   */
  build(deck: 0 | 1, how?: { bars?: number; every?: number }): number;
  /** What is turned on both decks so that they have room beside each other; null takes it back. */
  fit(made: readonly [Made, Made] | null): void;
  /** The bass changes places: the deck that has it gives it up, the other gets it. Gives the one that has it now; null where only one plays. */
  swapBass(): 0 | 1 | null;
  /** The same with the drums in the two recordings. */
  swapDrums(): 0 | 1 | null;
  /** How loud the drums in a deck's recording are now, and everything else in it: what `onApart` was told last. */
  apart(deck: 0 | 1): { drums: number; music: number };
  /** Eight things to do to a record with one press. */
  pads: Pads;
  /** Call on every frame, or a few times a second in a hidden tab: it moves what takes time and keeps the decks in step. */
  tick(): void;
  setStyle(style: WayOver, bars?: number): void;
  setJump(beats: number): void;
  /** A recording was put on a deck: written down, so a set can be made again. */
  loaded(deck: 0 | 1, id: string): void;
  record(on: boolean): void;
  /** What was done since `record(true)`, in seconds from then. */
  log(): readonly DeskEvent[];
};

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const DECKS = ["a", "b"] as const;
const PAD = /^pad([1-8])$/;
/** Seconds between two looks at whether the decks are still in step. */
const LOOK = 0.2;
const AT_REST: Partial<Record<DeckControl, number>> = { level: 1, keylock: 1, drums: 1, music: 1 };
const CUTS = { cutDrums: "drums", cutMusic: "music" } as const;
const HOTS = /^hot([1-8])$/;
/** The ways over that have a button of their own. */
const ONE_PRESS = {
  blend: "blend",
  drop: "cut",
  echoOut: "echo",
  sweep: "filter",
  spinBack: "spin",
  buildUp: "rise",
} as const satisfies Record<string, WayOver>;

export function createDesk(o: DeskOptions): Desk {
  const values: Record<string, number> = { fader: 0, loudness: 0.8, auto: 0, record: 0 };
  for (const d of DECKS)
    for (const name of Object.keys(CONTROLS).filter((c) => c.startsWith("a.")))
      values[`${d}.${name.slice(2)}`] = AT_REST[name.slice(2) as DeckControl] ?? 0;
  // what the going-over adds to a channel for its length; the hand's own settings stay as they are
  const over = [
    { low: 0, filter: 0, echo: 0, hush: 0, drums: 0, music: 0 },
    { low: 0, filter: 0, echo: 0, hush: 0, drums: 0, music: 0 },
  ];
  /** Nothing is laid over the channels any more, and a record that was held back runs again. */
  const lift = () => {
    for (const x of over) x.low = x.filter = x.echo = x.hush = x.drums = x.music = 0;
    if (braked !== null) o.decks[braked].drag(1);
    braked = null;
  };
  /** The deck that a going-over holds back, to be let go when it is over. */
  let braked: 0 | 1 | null = null;
  /** What a build-up lays over its deck. */
  const climb = [
    { filter: 0, echo: 0, hush: 0 },
    { filter: 0, echo: 0, hush: 0 },
  ];
  let rising: (Climb & { deck: 0 | 1; roll: number; own: boolean }) | null = null;
  const made: [Made, Made] = [{ ...AS_IT_IS }, { ...AS_IT_IS }];
  let leaving: number | null = null; // how much of `made` a going-over still leaves in force
  let heldAt: number | null = null; // since when everything stands still, and a going-over waits
  let both = false;
  const held = [new Map<Pad, Held>(), new Map<Pad, Held>()] as const;
  let going:
    | (Omit<Going, "progress" | "startsIn"> & {
        t0: number;
        from: number;
        spun: boolean;
        /** Seconds the old one takes to run down before the new one begins (`brake`). */
        brake?: number;
        apart?: boolean;
      })
    | null = null;
  const loud = [
    { drums: 1, music: 1 },
    { drums: 1, music: 1 },
  ];
  /** Where a part of a recording was before a hand took it out, and since when the hand is on it. */
  const cuts: Partial<Record<Control, { was: number; since: number }>> = {};
  let looked = 0;
  let style: WayOver = "blend";
  let bars = 8;
  let jumpBeats = 4;
  let events: DeskEvent[] = [];
  let recordedFrom = 0;
  const loops = [4, 4];

  const note = (control: Control, value: number) => {
    if (values.record) events.push({ t: o.now() - recordedFrom, control, value });
  };
  const v = (name: string) => values[name] ?? 0;
  /** What makes room is for two that are heard together: slide to one side, or stop one, and the other is itself again. */
  const shareNow = () => {
    if (leaving !== null) return leaving;
    const x = v("fader");
    return both ? clamp(Math.min(x, 1 - x) / 0.25, 0, 1) : 0;
  };
  function sound(i: 0 | 1) {
    const share = shareNow();
    const d = DECKS[i];
    const s = o.strips[i];
    const laid = [...held[i].values()];
    const sum = (k: keyof Held) => laid.reduce((t, h) => t + (h[k] ?? 0), 0);
    const most = (k: keyof Held) => laid.reduce((t, h) => Math.max(t, h[k] ?? 0), 0);
    const m = made[i];
    const band = (k: "low" | "mid" | "high", more = 0) =>
      s.eq(k, clamp(v(`${d}.${k}`) + m[k] * share + sum(k) + more, -1, 1));
    const up = climb[i]!;
    s.gain(
      v(`${d}.level`) *
        (1 - (1 - m.level) * share) *
        (equalPower(v("fader"))[i] as number) *
        (1 - up.hush) *
        (1 - over[i]!.hush),
    );
    band("low", over[i]!.low);
    band("mid");
    band("high");
    s.tone(clamp(v(`${d}.filter`) + over[i]!.filter + sum("tone") + up.filter, -1, 1));
    s.effect("echo", clamp(Math.max(v(`${d}.echo`), most("echo")) + over[i]!.echo + up.echo, 0, 1));
    s.effect("space", Math.max(v(`${d}.space`), most("space")));
    s.effect("drive", Math.max(v(`${d}.drive`), most("drive")));
    for (const x of MOTIONS) s.motion(x, v(`${d}.${x}`));
    s.listen(v(`${d}.listen`) > 0);
    // drums that were left behind come back only where this one is all but alone: two beats out of step are heard at
    // once. A harmony goes over with the fader: half way there is still only the other one's.
    const other = both ? (i ? 1 - v("fader") : v("fader")) : 0;
    const drums = clamp(
      v(`${d}.drums`) + m.drums * Math.cbrt(clamp(other / 0.25, 0, 1)) + over[i]!.drums,
      0,
      1,
    );
    const music = clamp(
      v(`${d}.music`) + m.music * clamp(other / 0.5, 0, 1) + over[i]!.music,
      0,
      1,
    );
    const told = loud[i]!;
    if (told.drums === drums && told.music === music) return;
    Object.assign(told, { drums, music });
    o.onApart?.(i, { drums, music });
  }
  const pads = createPads({
    decks: o.decks,
    strips: o.strips,
    now: o.now,
    lay(i, name, h) {
      if (h) held[i].set(name, h);
      else held[i].delete(name);
      sound(i);
    },
    onChange: () => o.onChange?.(),
  });
  function all() {
    sound(0);
    sound(1);
    o.master?.(v("loudness"));
    o.onChange?.();
  }

  function set(control: Control, value: number) {
    const kind = CONTROLS[control];
    if (!kind) return;
    const [d, name] = control.includes(".")
      ? (control.split(".") as ["a" | "b", DeckControl])
      : [null, null];
    const i = d === "b" ? 1 : 0;
    const deck = o.decks[i];
    let to = kind === "balance" ? clamp(value, -1, 1) : clamp(value, 0, 1);
    if (control === "fader" && going) {
      // a hand on the fader takes it back
      going = null;
      leaving = null;
      lift();
      calm(true);
    }
    if (name === "speed") {
      // the middle is the recording's own speed; the ends are 8% slower and faster, as on a turntable
      deck.setRate(1 + to * 0.08);
    } else if (name === "keylock") deck.setKeylock(to > 0);
    else if (name === "sync") {
      if (to > 0) to = deck.sync(o.decks[1 - i] as Deck) ? 1 : 0;
      else deck.unsync();
    } else if (control === "record") {
      if (to > 0 && !values.record) {
        events = [];
        recordedFrom = o.now();
      }
      o.onAsk?.("record", to > 0);
    } else if (control === "auto") o.onAsk?.("auto", to > 0);
    // somebody wants them: what was left behind to fit is there again
    if ((name === "drums" || name === "music") && to > 0) made[i] = { ...made[i]!, [name]: 0 };
    values[control] = to;
    note(control, to);
    if (name === "echo" || name === "speed" || name === "sync") {
      const bpm = deck.state().bpm;
      if (bpm) o.strips[i].tempo(bpm);
    }
    all();
  }

  function press(control: Control, shift: boolean, asked?: boolean) {
    const [d, name] = control.includes(".")
      ? (control.split(".") as ["a" | "b", DeckControl])
      : [null, control];
    const i = d === "b" ? 1 : 0;
    const deck = o.decks[i];
    const hot = HOTS.exec(name);
    note(control, 1);
    if (!d) {
      if (name === "toA" || name === "toB") go(name === "toA" ? 0 : 1);
      else if (name in ONE_PRESS) {
        const to = v("fader") < 0.5 || !o.decks[0].state().playing ? 1 : 0;
        const went = go(to, { style: ONE_PRESS[name as keyof typeof ONE_PRESS] });
        if (!went && name === "buildUp") build(to ? 0 : 1);
      } else if (name === "stepA" || name === "stepB")
        set("fader", v("fader") + (name === "stepA" ? -0.05 : 0.05));
      else if (name === "auto" || name === "record") set(name, v(name) ? 0 : 1);
      return;
    }
    if (hot) {
      const n = Number(hot[1]) - 1;
      if (asked) deck.setHot(n);
      else if (shift) deck.setHot(n, null);
      else deck.hot(n);
    } else if (name === "play") deck.toggle();
    else if (name === "sync" || name === "keylock" || name === "listen")
      return set(control, v(control) ? 0 : 1);
    else if (name === "loop") deck.loop(deck.state().loop ? undefined : loops[i]);
    else if (name === "loopHalf" || name === "loopDouble") {
      const by = name === "loopHalf" ? 0.5 : 2;
      if (deck.state().loop) deck.loopScale(by);
      loops[i] = clamp(deck.state().loop?.beats ?? (loops[i] as number) * by, 1 / 8, 32);
    } else if (name === "back" || name === "on")
      deck.jump((name === "back" ? -1 : 1) * jumpBeats * (shift ? 4 : 1));
    else if (name === "filterDown" || name === "filterUp") {
      // two taps past the middle would be a lot: the middle catches the knob on its way through
      const at = v(`${d}.filter`);
      const next = at + (name === "filterDown" ? -0.2 : 0.2);
      return set(`${d}.filter`, Math.abs(next) < 0.1 || at * next < 0 ? 0 : next);
    }
    o.onChange?.();
  }

  const beatOf = (d: Deck) => {
    const g = d.grid();
    return isEven(g) ? g : null;
  };
  /** The time a deck keeps, a machine's or a person's; null where nothing can be brought into it. */
  const timeOf = (d: Deck): Grid | null => {
    const g = d.grid();
    return g && keepsTime(g) ? evened(g) : null;
  };
  /** The moment of the clock at which the next bar of a playing deck begins; as soon as can be when it keeps no time. */
  function onTheBar(d: Deck, least: number): number {
    const now = o.now();
    const g = timeOf(d);
    const s = d.state();
    if (!g || !s.playing || !s.bpm) return now + least;
    const place = d.positionAt(now);
    const speed = s.bpm / (tempoAt(g, place) || s.bpm);
    return now + (nextBar(g, place, least * speed) - place) / speed;
  }
  /**
   * A waiting deck comes in on the other one's bar, in step if the two can be
   * brought into one time. Gives the moment. A machine's beat leads: beside
   * somebody's playing it comes in at the tempo they have there, and from its
   * first beat on they are drawn along.
   */
  function bringIn(to: 0 | 1, least: number, from?: number): number {
    const into = o.decks[to];
    const other = o.decks[to ? 0 : 1];
    if (into.state().playing) return o.now();
    if (!other.state().playing) {
      if (from !== undefined) into.seek(from);
      into.play();
      return o.now();
    }
    const at = onTheBar(other, least);
    const theirs = timeOf(other);
    const mine = timeOf(into);
    if (mine && theirs) {
      if (isEven(mine) && !isEven(theirs)) {
        const tempo = tempoAt(theirs, other.positionAt(at), 16) * other.state().rate;
        const rate = syncRate(mine.bpm, tempo, SYNC_MOST);
        if (rate) {
          into.setRate(rate);
          if (other.sync(into, true)) values[`${DECKS[to ? 0 : 1]}.sync`] = 1;
        }
      } else if (into.sync(other, true)) values[`${DECKS[to]}.sync`] = 1;
    }
    into.start({ at, ...(from === undefined ? {} : { from }) });
    return at;
  }

  /** The deck builds up from now to that moment. */
  function rise(deck: 0 | 1, at: number, every: number, own: boolean) {
    rising = { deck, from: o.now(), at, every, own, roll: 0 };
    o.onRise?.({ from: rising.from, at, every });
  }
  function calm(called = false) {
    if (!rising) return;
    const { deck, roll, own } = rising;
    rising = null;
    for (const x of climb) x.filter = x.echo = x.hush = 0;
    if (roll) turn(deck, own, 0, 0, 0);
    if (called) o.onRise?.(null);
    all();
  }
  /** Its last beats go round and round: caught, where the record keeps a beat, and cut open and shut in time where it floats. */
  function turn(deck: 0 | 1, own: boolean, beats: number, every: number, at: number) {
    if (own) return o.decks[deck].roll(beats);
    if (!beats) return o.strips[deck].chop(null);
    const round = (every * beats) / (beats > 0.3 ? 2 : 1);
    const next = at - Math.floor((at - o.now() - 0.03) / round) * round;
    o.strips[deck].chop({ every: round, at: next, closed: 0.5 });
  }
  function build(deck: 0 | 1, how: { bars?: number; every?: number } = {}): number {
    const d = o.decks[deck];
    const s = d.state();
    const n = how.bars ?? 4;
    // one that is only joining may be there before it is over
    if (going && going.style !== "join") return 0;
    calm(true);
    if (!s.playing || !n) return 0;
    const g = beatOf(d);
    const every = g && s.bpm ? 60 / s.bpm : (how.every ?? 0.5);
    const long = n * (g ? barOf(g) : 4) * every;
    // it lands on a bar; one that is nearly over already does not count
    const at = g ? onTheBar(d, long - every) : o.now() + long;
    rise(deck, at, every, !!g);
    tick();
    return at;
  }
  /** On every frame of it. The last beats go round and round, shorter each time; the very last is silent. */
  function climbOn(now: number) {
    const r = rising;
    if (!r) return;
    const d = o.decks[r.deck];
    // the drums strike on the moment; the record has to be open by then. One that goes over stays shut
    const over_ = going?.style === "rise";
    const early = over_ ? 0 : 0.025;
    if (!d.state().playing || now >= r.at - early) return calm(!d.state().playing);
    const p = clamp((now - r.from) / (r.at - r.from), 0, 1);
    const left = (r.at - now) / r.every;
    const x = climb[r.deck]!;
    x.filter = 0.68 * Math.pow(p, 1.5);
    x.echo = 0.34 * p;
    x.hush = left <= 1 ? 1 : 0;
    if (over_) climb[1 - r.deck]!.hush = x.hush;
    // told a moment early, since a deck is heard a moment late
    const soon = left - 0.15 / r.every;
    const roll = soon <= 1 ? 0 : soon <= 2 ? 0.25 : soon <= 4 ? 0.5 : soon <= 8 && p > 0.3 ? 1 : 0;
    if (roll !== r.roll) {
      r.roll = roll;
      turn(r.deck, r.own, roll, r.every, r.at);
    }
    all();
  }

  function join(to: 0 | 1, how: { seconds?: number; from?: number } = {}): boolean {
    if (!o.decks[to].state().loaded) return false;
    const alone = !o.decks[to ? 0 : 1].state().playing;
    const t0 = bringIn(to, 0.25, how.from);
    if (alone) {
      // nothing to join: it is simply heard
      values.fader = to;
      going = null;
      all();
      return true;
    }
    leaving = null;
    going = {
      to,
      style: "join",
      bars: 0,
      seconds: how.seconds ?? 4,
      t0,
      from: v("fader"),
      spun: false,
    };
    tick();
    return true;
  }

  function go(to: 0 | 1, how: GoHow = {}): boolean {
    const into = o.decks[to];
    const out = o.decks[to ? 0 : 1];
    if (!into.state().loaded) return false;
    const leaving = out.state();
    let how2 = how.style ?? style;
    if (how2 === "blend" && how.apart) how2 = beatOf(out) ? "echo" : "fade";
    if (how2 === "blend") how2 = beatOf(into) && beatOf(out) ? "bass" : "fade";
    // drums can only change hands, and beats only be taken in turns, where both keep a beat
    if (how2 === "stems" && !(beatOf(into) && beatOf(out))) how2 = "fade";
    if (how2 === "chase" && !(beatOf(into) && beatOf(out))) how2 = "cut";
    const n = how.bars ?? bars;
    const g = beatOf(out) ?? beatOf(into);
    const bpm = beatOf(out) ? leaving.bpm : beatOf(into) ? into.state().bpm : 0;
    // two that keep no beat take about as long as eight slow bars would
    const long = bpm ? (n * (g ? barOf(g) : 4) * 60) / bpm : n * 1.5;
    const up = how2 === "rise";
    const brakes = how2 === "brake";
    const sudden = how2 === "cut" || how2 === "spin" || up || brakes;
    const seconds = sudden || !leaving.playing ? 0 : (how.seconds ?? long);
    // one that floats builds up in the time of whatever comes
    const every =
      beatOf(out) && leaving.bpm ? 60 / leaving.bpm : (how.every ?? (bpm ? 60 / bpm : 0.5));
    const climbs = (how.bars ?? 4) * (g ? barOf(g) : 4) * every;
    // a record thrown back needs a moment to be heard as one
    const least = !leaving.playing
      ? 0
      : up
        ? climbs - (beatOf(out) ? every : 0)
        : brakes
          ? (g ? barOf(g) : 2) * every
          : how2 === "spin"
            ? 0.9
            : sudden
              ? 0.12
              : 0.25;
    const running = into.state().playing;
    // where one of them goes before the other one comes, that one begins when it is heard, and no moment of it is lost
    const apart = !!how.apart && !sudden && how2 !== "echo";
    const late = apart || how2 === "echo" ? seconds / 2 : 0;
    const t0 = running
      ? sudden && leaving.playing
        ? onTheBar(out, least)
        : o.now()
      : bringIn(to, least + late, how.from) - late;
    going = {
      to,
      style: how2,
      bars: n,
      seconds,
      t0,
      from: v("fader"),
      spun: false,
      apart,
      brake: brakes && leaving.playing ? Math.min(least, t0 - o.now()) : 0,
    };
    calm(true);
    if (up && leaving.playing) rise(to ? 0 : 1, t0, every, !!beatOf(out));
    tick();
    return true;
  }

  /** The drums in the recordings change hands: those of `to` are heard, and the other one leaves its own behind. */
  function handDrums(to: 0 | 1) {
    made[to] = { ...made[to]!, drums: 0 };
    made[1 - to] = { ...made[1 - to]!, drums: -1 };
  }

  function tick() {
    pads.tick();
    const now = o.now();
    const two = o.decks[0].state().playing && o.decks[1].state().playing;
    if (two !== both) {
      both = two;
      all();
    }
    if (now - looked >= LOOK || now < looked) {
      looked = now;
      for (const d of o.decks) d.follow();
    }
    climbOn(now);
    // a record plays again: nothing stands still any more, however that came about
    if (heldAt !== null && o.decks.some((d) => d.state().playing)) release();
    if (!going || heldAt !== null) return;
    const g = going;
    if (g.style === "spin" && !g.spun && o.decks[g.to ? 0 : 1].state().playing) {
      g.spun = true;
      o.onSpin?.(g.to ? 0 : 1, Math.max(0.3, g.t0 - now));
      o.decks[g.to ? 0 : 1].pause();
    }
    if (g.brake && now < g.t0 && o.decks[g.to ? 0 : 1].state().playing) {
      // it runs down, lower and lower, and what is left of it goes quiet before it stands
      const q = clamp(1 - (g.t0 - now) / g.brake, 0, 1);
      braked = g.to ? 0 : 1;
      o.decks[braked].drag(1 - 0.6 * q);
      over[1 - g.to]!.hush = q < 0.5 ? 0 : ((q - 0.5) * 2) ** 2;
      return all();
    }
    if (now < g.t0) return void o.onChange?.();
    const p = g.seconds ? clamp((now - g.t0) / g.seconds, 0, 1) : 1;
    const into = over[g.to]!;
    const out = over[1 - g.to]!;
    // at the half one is there instead of the other: a moment early, so that its first stroke is whole
    const half = p >= 0.5 - 0.06 / (g.seconds || 1);
    const glide = (x: number) => (g.apart ? (half ? g.to : g.from) : g.from + (g.to - g.from) * x);
    if (g.style === "join") {
      // half way over, and there it stays: both are heard
      values.fader = g.from + (0.5 - g.from) * Math.sin((p * Math.PI) / 2);
      if (p >= 1) {
        going = null;
        note("fader", 0.5);
      }
      return all();
    }
    // what made room for the other is given back as the other leaves; a bass comes back when the other's goes
    leaving = g.style === "bass" ? (p < 0.5 ? 1 : 0) : 1 - p;
    if (g.style === "bass") {
      // the two basses are never together: the new one waits until the old one has gone, half way
      into.low = p < 0.5 ? -1 : 0;
      out.low = p < 0.5 ? 0 : -1;
      values.fader = glide(p);
    } else if (g.style === "filter") {
      out.filter = 0.85 * (g.apart ? Math.min(1, 2 * p) : p);
      into.filter = -0.6 * (1 - p);
      values.fader = glide(p);
    } else if (g.style === "stems") {
      // the drums change hands on the bar and the musics half way: never two of either
      out.drums = -1;
      into.music = half ? 0 : -1;
      out.low = half ? -1 : 0;
      out.filter = half ? 0.85 * (2 * p - 1) : 0;
      values.fader = half ? 0.5 + (g.to - 0.5) * (2 * p - 1) : 0.5;
    } else if (g.style === "chase") {
      // beat for beat the one, then the other; in the second bar it is nearly all the new one
      const n = 8;
      const k = Math.min(n - 1, Math.floor(p * n + 1e-6));
      // wholly the one or wholly the other, wherever the slider stood before
      values.fader = (k < n / 2 ? k % 2 === 1 : k !== n / 2 + 1) ? g.to : 1 - g.to;
    } else if (g.style === "echo") {
      // the old one is left in its own echo: it is gone at the half, and its echo rings to the end
      out.echo = Math.min(1, p * 2) * 0.8;
      values.fader = half ? g.to : g.from;
    } else values.fader = glide(p);
    if (g.apart) out.hush = Math.min(1, (p / 0.45) ** 2);
    // and so do the drums that the new one had left behind
    if (p >= 0.5 && made[g.to]!.drums < 0) handDrums(g.to);
    const over_ = p >= 1;
    if (over_) {
      going = null;
      lift();
      made[0] = { ...AS_IT_IS };
      made[1] = { ...AS_IT_IS };
      leaving = null;
      values.fader = g.to;
      o.decks[g.to ? 0 : 1].pause();
      o.decks[g.to].unsync();
      values["a.sync"] = values["b.sync"] = 0;
      note("fader", g.to);
    }
    all();
    if (over_) o.onOver?.(g.to);
  }

  /** On again: what waited goes on from where it was. */
  function release(): void {
    if (heldAt === null) return;
    if (going) going.t0 += o.now() - heldAt;
    heldAt = null;
  }

  all();
  return {
    /**
     * Everything stands still, as when all of it is paused: a going-over waits
     * where it is, instead of running on with nobody hearing it.
     */
    hold() {
      if (heldAt === null) heldAt = o.now();
    },
    release,
    state: () => ({
      values: { ...values },
      going: going && {
        to: going.to,
        style: going.style,
        bars: going.bars,
        seconds: going.seconds,
        progress: going.seconds ? clamp(((heldAt ?? o.now()) - going.t0) / going.seconds, 0, 1) : 0,
        startsIn: Math.max(0, going.t0 - (heldAt ?? o.now())),
      },
      building: rising && {
        deck: rising.deck,
        at: rising.at,
        progress: clamp((o.now() - rising.from) / (rising.at - rising.from), 0, 1),
      },
      made: [{ ...made[0]! }, { ...made[1]! }],
      recording: v("record") > 0,
      jumpBeats,
      loopBeats: loops[0] as number,
    }),
    value: (c) => v(c),
    set,
    move(m) {
      const kind = CONTROLS[m.control];
      if (!kind || m.control === "shift") return;
      const [d, name] = m.control.includes(".")
        ? (m.control.split(".") as ["a" | "b", DeckControl])
        : [null, null];
      const deck = o.decks[d === "b" ? 1 : 0];
      if ("value" in m) return set(m.control, m.value);
      if ("steps" in m) {
        if (name === "wheel") {
          // a turned wheel moves a waiting record by hand, and pushes a running one a little
          const s = deck.state();
          if (s.playing) deck.seek(s.position + m.steps * 0.004);
          else deck.seek(clamp(s.position + m.steps * 0.02, 0, s.seconds));
        } else if (kind === "level" || kind === "balance")
          set(m.control, v(m.control) + m.steps / 64);
        return;
      }
      if (kind === "hold") {
        const pad = name && PADS[Number(PAD.exec(name)?.[1] ?? 0) - 1];
        if (pad) {
          if (m.down) pads.press(d === "b" ? 1 : 0, pad, m.ago);
          else pads.release(d === "b" ? 1 : 0, pad, m.ago);
        } else if (name === "cutDrums" || name === "cutMusic") {
          const part = `${d as "a" | "b"}.${CUTS[name]}` as const;
          const cut = cuts[part];
          const now = o.now() - (m.ago ?? 0);
          if (m.down) {
            // what is taken out comes back as loud as it was, also where it was out only to fit
            const was = v(part) || cut?.was || 1;
            cuts[part] = { was, since: now };
            set(part, loud[d === "b" ? 1 : 0]![CUTS[name]] ? 0 : was);
          } else if (cut && now - cut.since >= TAP) set(part, v(part) ? 0 : cut.was);
        } else if (name === "cue") deck.cue(m.down);
        else if (name === "slower" || name === "faster")
          deck.bend(m.down ? (name === "slower" ? -1 : 1) : 0);
        note(m.control, m.down ? 1 : 0);
        return void o.onChange?.();
      }
      if (kind === "press") {
        if (m.down) press(m.control, m.shift, m.set);
        return;
      }
      // a fader moved by a key: all the way, or back
      if (m.down) set(m.control, v(m.control) ? 0 : 1);
    },
    go,
    join,
    build,
    fit(two) {
      made[0] = { ...(two?.[0] ?? AS_IT_IS) };
      made[1] = { ...(two?.[1] ?? AS_IT_IS) };
      all();
    },
    swapDrums() {
      if (!both) return null;
      const gets = loud[0]!.drums >= loud[1]!.drums ? 1 : 0;
      handDrums(gets);
      set(`${DECKS[gets]}.drums`, 1);
      return gets;
    },
    apart: (deck) => ({ ...loud[deck]! }),
    swapBass() {
      if (!both) return null;
      const low = (i: 0 | 1) => v(`${DECKS[i]}.low`) + made[i].low;
      const had = low(0) >= low(1) ? 0 : 1;
      const gets = had ? 0 : 1;
      made[had] = { ...made[had], low: -1 - Math.max(0, v(`${DECKS[had]}.low`)) };
      made[gets] = { ...made[gets], low: 0 };
      if (v(`${DECKS[gets]}.low`) < 0) set(`${DECKS[gets]}.low`, 0);
      all();
      return gets;
    },
    pads,
    tick,
    setStyle(s, n) {
      style = s;
      if (n) bars = clamp(Math.round(n), 1, 64);
      o.onChange?.();
    },
    setJump(beats) {
      jumpBeats = clamp(beats, 1 / 8, 64);
      o.onChange?.();
    },
    loaded(deck, id) {
      if (values.record) events.push({ t: o.now() - recordedFrom, deck, load: id });
      // a new record begins as it was made: its speed is its own, no pad is on it, nothing moves it, and all of it is there
      for (const x of MOTIONS) values[`${DECKS[deck]}.${x}`] = 0;
      values[`${DECKS[deck]}.drums`] = values[`${DECKS[deck]}.music`] = 1;
      values[`${DECKS[deck]}.sync`] = values[`${DECKS[deck]}.speed`] = 0;
      if (rising?.deck === deck) calm(true);
      pads.clear(deck, true);
      sound(deck);
      o.onChange?.();
    },
    record: (on) => set("record", on ? 1 : 0),
    log: () => events,
  };
}
