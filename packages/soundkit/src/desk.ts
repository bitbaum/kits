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
import type { Deck } from "./deck.js";
import { AS_IT_IS, LOCKS, type Made } from "./fit.js";
import { barOf, nextBar } from "./grid.js";
import { equalPower } from "./mix.js";
import type { Strip } from "./mixer.js";
import { createPads, PADS, type Held, type Pad, type Pads } from "./pads.js";

/**
 * How one goes over to the other deck. `blend` takes the best slow way there is:
 * the basses swapped when both have a beat, else a fade. `spin` throws the old
 * record backwards and drops the new one on the next bar.
 */
export const WAYS_OVER = ["blend", "fade", "bass", "filter", "echo", "cut", "spin"] as const;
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

export type DeskNow = {
  /** Every fader, knob and switch by its name: where it stands. */
  values: Readonly<Record<string, number>>;
  going: Going | null;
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
  onChange?: () => void;
};

export type Desk = {
  state(): DeskNow;
  value(control: Control): number;
  /** Anything a hand does. `set` on a hot cue puts it where the deck is. */
  move(m: ControlMove & { set?: boolean }): void;
  /** Put a fader or knob somewhere, or a switch on (1) or off (0). */
  set(control: Control, value: number): void;
  /** Go over to a deck in time. False if there is nothing on it to go to. `from`: the second it begins at, if it is not playing yet. */
  go(to: 0 | 1, how?: { bars?: number; style?: WayOver; from?: number }): boolean;
  /** Bring a waiting deck in beside the one that plays, on its next bar, and stay in the middle. */
  join(to: 0 | 1, how?: { seconds?: number; from?: number }): boolean;
  /** What is turned on both decks so that they have room beside each other; null takes it back. */
  fit(made: readonly [Made, Made] | null): void;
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
const AT_REST: Partial<Record<DeckControl, number>> = { level: 1, keylock: 1 };
const HOTS = /^hot([1-8])$/;
/** The ways over that have a button of their own. */
const ONE_PRESS = {
  blend: "blend",
  drop: "cut",
  echoOut: "echo",
  sweep: "filter",
  spinBack: "spin",
} as const satisfies Record<string, WayOver>;

export function createDesk(o: DeskOptions): Desk {
  const values: Record<string, number> = { fader: 0, loudness: 0.8, auto: 0, record: 0 };
  for (const d of DECKS)
    for (const name of Object.keys(CONTROLS).filter((c) => c.startsWith("a.")))
      values[`${d}.${name.slice(2)}`] = AT_REST[name.slice(2) as DeckControl] ?? 0;
  // what the going-over adds to a channel for its length; the hand's own settings stay as they are
  const over = [
    { low: 0, filter: 0, echo: 0 },
    { low: 0, filter: 0, echo: 0 },
  ];
  const made: [Made, Made] = [{ ...AS_IT_IS }, { ...AS_IT_IS }];
  let leaving: number | null = null; // how much of `made` a going-over still leaves in force
  let both = false;
  const held = [new Map<Pad, Held>(), new Map<Pad, Held>()] as const;
  let going:
    (Omit<Going, "progress" | "startsIn"> & { t0: number; from: number; spun: boolean }) | null =
    null;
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
    s.gain(v(`${d}.level`) * (1 - (1 - m.level) * share) * (equalPower(v("fader"))[i] as number));
    band("low", over[i]!.low);
    band("mid");
    band("high");
    s.tone(clamp(v(`${d}.filter`) + over[i]!.filter + sum("tone"), -1, 1));
    s.effect("echo", clamp(Math.max(v(`${d}.echo`), most("echo")) + over[i]!.echo, 0, 1));
    s.effect("space", Math.max(v(`${d}.space`), most("space")));
    s.effect("drive", Math.max(v(`${d}.drive`), most("drive")));
    s.listen(v(`${d}.listen`) > 0);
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
      for (const x of over) x.low = x.filter = x.echo = 0;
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
      else if (name in ONE_PRESS)
        go(v("fader") < 0.5 || !o.decks[0].state().playing ? 1 : 0, {
          style: ONE_PRESS[name as keyof typeof ONE_PRESS],
        });
      else if (name === "stepA" || name === "stepB")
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
    // a grid that does not say is one somebody chose to put there
    return g && (g.steady ?? 1) >= LOCKS ? g : null;
  };
  /** The moment of the clock at which the next bar of a playing deck begins; as soon as can be when it keeps no beat. */
  function onTheBar(d: Deck, least: number): number {
    const now = o.now();
    const g = beatOf(d);
    const s = d.state();
    if (!g || !s.playing || !s.bpm) return now + least;
    const speed = s.bpm / (g.bpm || s.bpm);
    const place = d.positionAt(now);
    return now + (nextBar(g, place, least * speed) - place) / speed;
  }
  /** A waiting deck comes in on the other one's bar, in step if the two can walk in step. Gives the moment. */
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
    if (beatOf(into) && beatOf(other) && into.sync(other, true)) values[`${DECKS[to]}.sync`] = 1;
    into.start({ at, ...(from === undefined ? {} : { from }) });
    return at;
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

  function go(to: 0 | 1, how: { bars?: number; style?: WayOver; from?: number } = {}): boolean {
    const into = o.decks[to];
    const out = o.decks[to ? 0 : 1];
    if (!into.state().loaded) return false;
    const leaving = out.state();
    let how2 = how.style ?? style;
    if (how2 === "blend") how2 = beatOf(into) && beatOf(out) ? "bass" : "fade";
    const n = how.bars ?? bars;
    const g = beatOf(out) ?? beatOf(into);
    const bpm = beatOf(out) ? leaving.bpm : beatOf(into) ? into.state().bpm : 0;
    // two that keep no beat take about as long as eight slow bars would
    const long = bpm ? (n * (g ? barOf(g) : 4) * 60) / bpm : n * 1.5;
    const sudden = how2 === "cut" || how2 === "spin";
    const seconds = sudden || !leaving.playing ? 0 : long;
    // a record thrown back needs a moment to be heard as one
    const least = !leaving.playing ? 0 : how2 === "spin" ? 0.9 : sudden ? 0.12 : 0.25;
    const running = into.state().playing;
    const t0 = running
      ? sudden && leaving.playing
        ? onTheBar(out, least)
        : o.now()
      : bringIn(to, least, how.from);
    going = { to, style: how2, bars: n, seconds, t0, from: v("fader"), spun: false };
    tick();
    return true;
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
    if (!going) return;
    const g = going;
    if (g.style === "spin" && !g.spun && o.decks[g.to ? 0 : 1].state().playing) {
      g.spun = true;
      o.onSpin?.(g.to ? 0 : 1, Math.max(0.3, g.t0 - now));
      o.decks[g.to ? 0 : 1].pause();
    }
    if (now < g.t0) return void o.onChange?.();
    const p = g.seconds ? clamp((now - g.t0) / g.seconds, 0, 1) : 1;
    const into = over[g.to]!;
    const out = over[1 - g.to]!;
    const glide = (x: number) => g.from + (g.to - g.from) * x;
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
      out.filter = 0.85 * p;
      into.filter = -0.6 * (1 - p);
      values.fader = glide(p);
    } else if (g.style === "echo") {
      // the old one is left in its own echo: it is gone at the half, and its echo rings to the end
      out.echo = Math.min(1, p * 2) * 0.8;
      values.fader = p < 0.5 ? g.from : g.to;
    } else values.fader = glide(p);
    const over_ = p >= 1;
    if (over_) {
      going = null;
      for (const x of over) x.low = x.filter = x.echo = 0;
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

  all();
  return {
    state: () => ({
      values: { ...values },
      going: going && {
        to: going.to,
        style: going.style,
        bars: going.bars,
        seconds: going.seconds,
        progress: going.seconds ? clamp((o.now() - going.t0) / going.seconds, 0, 1) : 0,
        startsIn: Math.max(0, going.t0 - o.now()),
      },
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
          if (m.down) pads.press(d === "b" ? 1 : 0, pad);
          else pads.release(d === "b" ? 1 : 0, pad);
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
    fit(two) {
      made[0] = { ...(two?.[0] ?? AS_IT_IS) };
      made[1] = { ...(two?.[1] ?? AS_IT_IS) };
      all();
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
      // a new record begins as it was made: its speed is its own, and no pad is on it
      values[`${DECKS[deck]}.sync`] = values[`${DECKS[deck]}.speed`] = 0;
      pads.clear(deck, true);
      o.onChange?.();
    },
    record: (on) => set("record", on ? 1 : 0),
    log: () => events,
  };
}
