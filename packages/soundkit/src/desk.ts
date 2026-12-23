/**
 * The desk: two decks, a channel for each, the fader between them, and one
 * door (`move`) through which every hand plays it: keys, a MIDI controller, a
 * pointer on the screen. It also plays the move a DJ makes most, going over
 * from one deck to the other in time, by itself (`go`), and it can write down
 * everything that is done on it, so a set can be heard again or made into a
 * file later.
 *
 * Nothing here makes sound: decks and channels are handed in.
 */
import { CONTROLS, type Control, type ControlMove, type DeckControl } from "./controls.js";
import type { Deck } from "./deck.js";
import { barOf } from "./grid.js";
import { equalPower } from "./mix.js";
import type { Strip } from "./mixer.js";

/** How one goes over to the other deck. */
export const WAYS_OVER = ["fade", "bass", "filter", "echo", "cut"] as const;
export type WayOver = (typeof WAYS_OVER)[number];

export type DeskEvent =
  { t: number; control: Control; value: number } | { t: number; deck: 0 | 1; load: string };

export type Going = { to: 0 | 1; style: WayOver; bars: number; seconds: number; progress: number };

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
  onChange?: () => void;
};

export type Desk = {
  state(): DeskNow;
  value(control: Control): number;
  /** Anything a hand does. `set` on a hot cue puts it where the deck is. */
  move(m: ControlMove & { set?: boolean }): void;
  /** Put a fader or knob somewhere, or a switch on (1) or off (0). */
  set(control: Control, value: number): void;
  /** Go over to a deck in time. False if there is nothing on it to go to. */
  go(to: 0 | 1, how?: { bars?: number; style?: WayOver }): boolean;
  /** Call on every frame while `state().going`: it moves what the going-over moves. */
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
const AT_REST: Partial<Record<DeckControl, number>> = { level: 1, keylock: 1 };
const HOTS = /^hot([1-8])$/;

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
  let going: (Going & { t0: number; from: number }) | null = null;
  let style: WayOver = "fade";
  let bars = 8;
  let jumpBeats = 4;
  let events: DeskEvent[] = [];
  let recordedFrom = 0;
  const loops = [4, 4];

  const note = (control: Control, value: number) => {
    if (values.record) events.push({ t: o.now() - recordedFrom, control, value });
  };
  const v = (name: string) => values[name] ?? 0;
  function sound(i: 0 | 1) {
    const d = DECKS[i];
    const s = o.strips[i];
    s.gain(v(`${d}.level`) * (equalPower(v("fader"))[i] as number));
    s.eq("low", clamp(v(`${d}.low`) + over[i]!.low, -1, 1));
    s.eq("mid", v(`${d}.mid`));
    s.eq("high", v(`${d}.high`));
    s.tone(clamp(v(`${d}.filter`) + over[i]!.filter, -1, 1));
    s.effect("echo", clamp(v(`${d}.echo`) + over[i]!.echo, 0, 1));
    s.effect("space", v(`${d}.space`));
    s.effect("drive", v(`${d}.drive`));
    s.listen(v(`${d}.listen`) > 0);
  }
  const all = () => {
    sound(0);
    sound(1);
    o.master?.(v("loudness"));
    o.onChange?.();
  };

  function set(control: Control, value: number) {
    const kind = CONTROLS[control];
    if (!kind) return;
    const [d, name] = control.includes(".")
      ? (control.split(".") as ["a" | "b", DeckControl])
      : [null, null];
    const i = d === "b" ? 1 : 0;
    const deck = o.decks[i];
    let to = kind === "balance" ? clamp(value, -1, 1) : clamp(value, 0, 1);
    if (control === "fader" && going) going = null; // a hand on the fader takes it back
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
      else if (name === "stepA" || name === "stepB")
        set("fader", v("fader") + (name === "stepA" ? -0.05 : 0.05));
      else if (name === "blend") go(v("fader") < 0.5 ? 1 : 0);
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

  function go(to: 0 | 1, how: { bars?: number; style?: WayOver } = {}): boolean {
    const into = o.decks[to];
    const out = o.decks[1 - to] as Deck;
    if (!into.state().loaded) return false;
    const leaving = out.state();
    const how2 = how.style ?? style;
    if (!into.state().playing) {
      // it comes in on the other one's beat, and on its one
      if (leaving.playing && into.sync(out, true)) values[`${DECKS[to]}.sync`] = 1;
      into.play();
    }
    const n = how.bars ?? bars;
    const bpm = leaving.playing ? leaving.bpm : 0;
    const g = out.grid();
    const metre = g ? barOf(g) : 4;
    const seconds = how2 === "cut" || !leaving.playing ? 0 : bpm ? (n * metre * 60) / bpm : n * 2;
    going = { to, style: how2, bars: n, seconds, progress: 0, t0: o.now(), from: v("fader") };
    tick();
    return true;
  }

  function tick() {
    if (!going) return;
    const g = going;
    const p = g.seconds ? clamp((o.now() - g.t0) / g.seconds, 0, 1) : 1;
    g.progress = p;
    const into = over[g.to]!;
    const out = over[1 - g.to]!;
    const glide = (x: number) => g.from + (g.to - g.from) * x;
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
    if (p >= 1) {
      going = null;
      for (const x of over) x.low = x.filter = x.echo = 0;
      values.fader = g.to;
      const out2 = o.decks[1 - g.to] as Deck;
      if (g.seconds) out2.pause();
      values[`${DECKS[1 - g.to]}.sync`] = 0;
      note("fader", g.to);
    }
    all();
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
        progress: going.progress,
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
        if (name === "cue") deck.cue(m.down);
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
      values[`${DECKS[deck]}.sync`] = 0;
      o.onChange?.();
    },
    record: (on) => set("record", on ? 1 : 0),
    log: () => events,
  };
}
