/**
 * What a hand can do to the desk, by name, and what does it: a key of the
 * computer's keyboard, a pad, knob or fader of a MIDI controller, a pointer.
 *
 * A control has one name whatever moves it ("a.play", "b.low", "fader"), so a
 * page draws one desk and every kind of hand plays the same one. MIDI is taken
 * as it comes from any controller: a control is "learned" by naming it and then
 * touching the thing that should move it. Nothing here needs a controller, a
 * browser or a sound card.
 */

/** How a control is moved. */
export type ControlKind =
  /** Happens once when pressed. */
  | "press"
  /** Lasts as long as it is held. */
  | "hold"
  /** A place between 0 and 1: a fader. */
  | "level"
  /** A place between -1 and 1 that rests in the middle: an equaliser, a filter. */
  | "balance"
  /** Has no place, only a direction: a jog wheel, an endless knob. */
  | "turn";

const DECK = {
  play: "press",
  cue: "hold",
  sync: "press",
  keylock: "press",
  listen: "press",
  loop: "press",
  loopHalf: "press",
  loopDouble: "press",
  back: "press",
  on: "press",
  slower: "hold",
  faster: "hold",
  hot1: "press",
  hot2: "press",
  hot3: "press",
  hot4: "press",
  hot5: "press",
  hot6: "press",
  hot7: "press",
  hot8: "press",
  /** The eight pads (`PADS`, in their order): a tap stays, a hold lasts as long as the hand. */
  pad1: "hold",
  pad2: "hold",
  pad3: "hold",
  pad4: "hold",
  pad5: "hold",
  pad6: "hold",
  pad7: "hold",
  pad8: "hold",
  level: "level",
  /** How loud the drums in the recording are, and everything else in it (split.ts). */
  drums: "level",
  music: "level",
  /** One of the two gone, or back: a tap stays, a hold lasts as long as the hand. */
  cutDrums: "hold",
  cutMusic: "hold",
  low: "balance",
  mid: "balance",
  high: "balance",
  filter: "balance",
  filterDown: "press",
  filterUp: "press",
  speed: "balance",
  echo: "level",
  space: "level",
  drive: "level",
  swirl: "level",
  sway: "level",
  wobble: "level",
  wheel: "turn",
} as const satisfies Record<string, ControlKind>;
const DESK = {
  fader: "level",
  /** Go over to that deck in time, over a few bars: the one press a set is played with. */
  toA: "press",
  toB: "press",
  /** The fader a step that way. */
  stepA: "press",
  stepB: "press",
  /** Go over to the deck that is not on air, in one of five ways. */
  blend: "press",
  drop: "press",
  echoOut: "press",
  sweep: "press",
  spinBack: "press",
  /** More and more, and on the bar the other one drops; with nothing on the other deck, this one does. */
  buildUp: "press",
  auto: "press",
  record: "press",
  loudness: "level",
  shift: "hold",
} as const satisfies Record<string, ControlKind>;

export type DeckControl = keyof typeof DECK;
export type Control = `${"a" | "b"}.${DeckControl}` | keyof typeof DESK;

export const CONTROLS: Readonly<Record<Control, ControlKind>> = Object.freeze({
  ...Object.fromEntries(
    (["a", "b"] as const).flatMap((d) =>
      Object.entries(DECK).map(([name, kind]) => [`${d}.${name}`, kind]),
    ),
  ),
  ...DESK,
}) as Record<Control, ControlKind>;

export const isControl = (x: unknown): x is Control =>
  typeof x === "string" && Object.hasOwn(CONTROLS, x);

/**
 * What a moved control says: pressed or let go, a new place, or steps turned.
 * `ago`: so many seconds ago the hand really moved; a busy page hears of it late.
 */
export type ControlMove = { control: Control; shift: boolean; ago?: number } & (
  { down: boolean } | { value: number } | { steps: number }
);

// ---- MIDI, as any controller sends it

export type MidiMessage = {
  kind: "note" | "knob" | "bend";
  /** 1–16. */
  channel: number;
  /** The note or controller number; 0 for a bend. */
  number: number;
  /** 0–1. A note let go is 0. */
  value: number;
  /** The byte as it came (0–127), for knobs that send steps. */
  raw: number;
};

/** A message as the Web MIDI API hands it over. Clock, sysex and the like are `null`. */
export function readMidi(bytes: ArrayLike<number>): MidiMessage | null {
  const status = bytes[0] ?? 0;
  const type = status & 0xf0;
  const channel = (status & 0x0f) + 1;
  const a = bytes[1] ?? 0;
  const b = bytes[2] ?? 0;
  if (type === 0x90 || type === 0x80)
    return {
      kind: "note",
      channel,
      number: a,
      value: type === 0x90 ? b / 127 : 0,
      raw: type === 0x90 ? b : 0,
    };
  if (type === 0xb0) return { kind: "knob", channel, number: a, value: b / 127, raw: b };
  if (type === 0xe0)
    return { kind: "bend", channel, number: 0, value: ((b << 7) | a) / 16383, raw: b };
  return null;
}

/** Which thing on the controller it was, whatever its value. */
export const midiSource = (m: MidiMessage): string => `${m.kind}:${m.channel}:${m.number}`;

/** How an endless knob counts: 1/127 around nothing, or 65/63 around 64. */
export type Steps = "around0" | "around64";

/** Steps turned, right is positive. */
export function midiSteps(raw: number, how: Steps): number {
  if (how === "around64") return raw - 64;
  return raw < 64 ? raw : raw - 128;
}

export type Binding = { control: Control; steps?: Steps; shift?: boolean };
/** By `midiSource`; with a "+" after it, what the thing moves while shift is held. */
export type Bindings = Record<string, Binding>;

/**
 * Is this thing a fader or an endless knob? A fader's values wander; an endless
 * knob only ever says "one step" in a few fixed values. Told from the values
 * seen while somebody wiggles it.
 */
export function stepsOf(raws: readonly number[]): Steps | null {
  if (raws.length < 3) return null;
  const all = (ok: (v: number) => boolean) => raws.every(ok);
  if (all((v) => v === 63 || v === 65 || v === 62 || v === 66)) return "around64";
  if (all((v) => (v >= 1 && v <= 3) || (v >= 125 && v <= 127))) return "around0";
  return null;
}

export type MidiMap = {
  bindings(): Bindings;
  /** The next thing touched moves this control (`shift`: only while shift is held). `null` stops waiting. */
  learn(control: Control | null, shift?: boolean): void;
  learning(): Control | null;
  forget(control: Control): void;
  clear(): void;
  /** A message from the controller: what it moves, if anything. While learning, it is bound and `null` comes back. */
  take(m: MidiMessage): ControlMove | null;
  /** Tell it where the screen's control is, so a fader does not make it leap (see `take`). */
  placed(control: Control, value: number): void;
  subscribe(fn: () => void): () => void;
};

type Store = { getItem(k: string): string | null; setItem(k: string, v: string): void };

/**
 * What a person's controller moves, kept on the device.
 *
 * A fader that stands somewhere else than the control on the screen does not
 * make it leap: it is ignored until it has passed the control's place once
 * ("soft takeover"), which `placed` reports after every change made otherwise.
 */
export function midiMap(storage: Store | null, key = "soundkit:midi"): MidiMap {
  let map: Bindings = {};
  try {
    const raw = JSON.parse(storage?.getItem(key) ?? "{}") as unknown;
    if (raw && typeof raw === "object")
      for (const [source, b] of Object.entries(raw as Record<string, Binding>))
        if (b && isControl(b.control)) map[source] = b;
  } catch {
    /* unreadable: nothing learned yet */
  }
  let waiting: { control: Control; shift: boolean; source?: string; raws: number[] } | null = null;
  let shift = false;
  const place = new Map<Control, number>(); // where the screen's control is
  const hand = new Map<string, number>(); // where the controller's fader was last
  const caught = new Set<string>();
  const listeners = new Set<() => void>();
  const changed = () => {
    try {
      storage?.setItem(key, JSON.stringify(map));
    } catch {
      /* full or off */
    }
    listeners.forEach((fn) => fn());
  };
  const bind = (source: string, b: Binding) => {
    for (const [s, old] of Object.entries(map)) if (old.control === b.control) delete map[s];
    map[b.shift ? `${source}+` : source] = b;
    waiting = null;
    changed();
  };

  return {
    bindings: () => ({ ...map }),
    learning: () => waiting?.control ?? null,
    learn(control, withShift = false) {
      waiting = control ? { control, shift: withShift, raws: [] } : null;
      listeners.forEach((fn) => fn());
    },
    forget(control) {
      for (const [s, b] of Object.entries(map)) if (b.control === control) delete map[s];
      changed();
    },
    clear() {
      map = {};
      changed();
    },
    placed(control, value) {
      place.set(control, value);
      for (const [s, b] of Object.entries(map)) if (b.control === control) caught.delete(s);
    },
    take(m) {
      const source = midiSource(m);
      if (waiting) {
        const kind = CONTROLS[waiting.control];
        const b: Binding = { control: waiting.control, ...(waiting.shift ? { shift: true } : {}) };
        if (m.kind === "note") {
          if (m.value > 0) bind(source, b);
          return null;
        }
        if (kind === "press" || kind === "hold") {
          if (m.value > 0.5) bind(source, b);
          return null;
        }
        // a knob: a few values tell a fader from an endless one
        if (waiting.source !== source) waiting = { ...waiting, source, raws: [] };
        waiting.raws.push(m.raw);
        const steps = stepsOf(waiting.raws);
        if (waiting.raws.length >= 4 || (steps && kind === "turn"))
          bind(source, steps ? { ...b, steps } : b);
        return null;
      }
      // with shift held a thing may move something else; if it does not, it moves what it always moves
      const b = (shift && map[`${source}+`]) || map[source];
      if (!b) return null;
      const kind = CONTROLS[b.control];
      if (b.control === "shift") {
        shift = m.value > 0;
        return { control: "shift", shift, down: shift };
      }
      const base = { control: b.control, shift };
      if (kind === "press" || kind === "hold") return { ...base, down: m.value > 0 };
      if (b.steps || kind === "turn")
        return { ...base, steps: midiSteps(m.raw, b.steps ?? "around64") };
      const value = kind === "balance" ? m.value * 2 - 1 : m.value;
      const at = place.get(b.control);
      const before = hand.get(source);
      hand.set(source, value);
      if (at !== undefined && !caught.has(source)) {
        const reached =
          Math.abs(value - at) < 0.04 ||
          (before !== undefined && (before - at) * (value - at) <= 0);
        if (!reached) return null;
        caught.add(source);
      }
      place.set(b.control, value);
      return { ...base, value };
    },
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
}

// ---- the computer's keyboard

/**
 * A desk for two hands on a laptop: the left hand has deck A, the right hand
 * deck B. Each has its eight pads as two rows of four, as they lie on a DJ's
 * controller, beside them the two parts of a recording (its drums above, the
 * rest below), and under them the play key and the few that move the record. The
 * arrows slide from one deck to the other, with Shift they go over in time.
 * Keys are named by where they are (`KeyboardEvent.code`), so the shapes hold
 * on every keyboard layout. Shift and a key of the upper row is a place to come
 * back to: the first press puts it there, the next jumps to it.
 */
export type KeyMap = Readonly<Record<string, { plain: Control; shift?: Control }>>;

const hand = (
  d: "a" | "b",
  k: {
    pads: readonly string[];
    drums: string;
    music: string;
    play: string;
    cue: string;
    back: string;
    on: string;
    loop: string;
    slower: string;
    faster: string;
    sync: string;
  },
): KeyMap => ({
  ...Object.fromEntries(
    k.pads.map((code, i) => [
      code,
      {
        plain: `${d}.pad${i + 1}` as Control,
        ...(i < 4 ? { shift: `${d}.hot${i + 1}` as Control } : {}),
      },
    ]),
  ),
  [k.drums]: { plain: `${d}.cutDrums` },
  [k.music]: { plain: `${d}.cutMusic` },
  [k.play]: { plain: `${d}.play` },
  [k.cue]: { plain: `${d}.cue`, shift: `${d}.listen` },
  [k.back]: { plain: `${d}.back` },
  [k.on]: { plain: `${d}.on` },
  [k.loop]: { plain: `${d}.loop` },
  [k.slower]: { plain: `${d}.slower`, shift: `${d}.loopHalf` },
  [k.faster]: { plain: `${d}.faster`, shift: `${d}.loopDouble` },
  [k.sync]: { plain: `${d}.sync`, shift: `${d}.keylock` },
});

export const KEYS: KeyMap = Object.freeze({
  // deck A: 1 2 3 4 5 / Q W E R T / A S D F / Z X C V
  ...hand("a", {
    pads: ["Digit1", "Digit2", "Digit3", "Digit4", "KeyQ", "KeyW", "KeyE", "KeyR"],
    drums: "Digit5",
    music: "KeyT",
    play: "KeyA",
    cue: "KeyS",
    back: "KeyD",
    on: "KeyF",
    loop: "KeyZ",
    slower: "KeyX",
    faster: "KeyC",
    sync: "KeyV",
  }),
  // deck B: 6 7 8 9 0 / Y U I O P / L K H J / M , . N
  ...hand("b", {
    pads: ["Digit7", "Digit8", "Digit9", "Digit0", "KeyU", "KeyI", "KeyO", "KeyP"],
    drums: "Digit6",
    music: "KeyY",
    play: "KeyL",
    cue: "KeyK",
    back: "KeyH",
    on: "KeyJ",
    loop: "KeyM",
    slower: "Comma",
    faster: "Period",
    sync: "KeyN",
  }),
  ArrowLeft: { plain: "stepA", shift: "toA" },
  ArrowRight: { plain: "stepB", shift: "toB" },
  Enter: { plain: "blend", shift: "auto" },
  // between the two hands
  KeyB: { plain: "buildUp" },
});

/** What a key does. */
export function keyMove(
  code: string,
  down: boolean,
  shift: boolean,
  keys: KeyMap = KEYS,
): ControlMove | null {
  const k = keys[code];
  if (!k) return null;
  // Shift has chosen the other control, so it says nothing more
  return shift && k.shift
    ? { control: k.shift, shift: false, down }
    : { control: k.plain, shift, down };
}

/** The key that moves a control, to write on it: "Q", "1", "←". */
export function keyFor(control: Control, keys: KeyMap = KEYS): string | null {
  for (const [code, k] of Object.entries(keys))
    if (k.plain === control)
      return code
        .replace(/^Key|^Digit/, "")
        .replace("ArrowLeft", "←")
        .replace("ArrowRight", "→")
        .replace("Comma", ",")
        .replace("Period", ".")
        .replace("Enter", "↵");
  return null;
}
