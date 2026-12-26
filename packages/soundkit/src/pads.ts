/**
 * Eight things a hand can do to a record while it plays, each with one press.
 *
 * Tap a pad and it stays on until it is tapped again; hold it and it is gone
 * when the hand lets go. Nobody has to be told: whichever a person tries first
 * works. Every one can be heard on any music, a held chord as well as drums, and
 * none can break anything: let go of all of them and the record is as it was,
 * also in its place.
 */
import type { Deck } from "./deck.js";
import { nextBar } from "./grid.js";
import type { Strip } from "./mixer.js";

export const PADS = [
  "echo",
  "distort",
  "water",
  "room",
  "radio",
  "chop",
  "stutter",
  "slow",
] as const;
export type Pad = (typeof PADS)[number];

/** What is laid over the hand's own knobs for as long as a pad is on. */
export type Held = Partial<
  Record<"tone" | "echo" | "space" | "drive" | "low" | "mid" | "high", number>
>;

/** What each does to the sound at an amount from 0 to 1. The other three move the record itself. */
const SOUND: Partial<Record<Pad, (much: number) => Held>> = {
  echo: (m) => ({ echo: 0.35 + 0.6 * m }),
  distort: (m) => ({ drive: 0.25 + 0.7 * m }),
  water: (m) => ({ tone: -(0.45 + 0.4 * m), space: 0.15 + 0.25 * m }),
  room: (m) => ({ space: 0.45 + 0.55 * m, tone: 0.06 }),
  // only what a small old speaker lets through
  radio: (m) => ({ low: -1, high: -(0.5 + 0.4 * m), mid: 0.7, drive: 0.15 + 0.3 * m }),
};

/** A press shorter than this is a tap. */
export const TAP = 0.3;
/** As far as `slow` pulls a record down, and how long it takes. */
const SLOW_BY = [0.9, 0.7] as const;
const SLOW_IN = 0.6;
/** What is left of its speed to a record that `slow` holds back so much, and how much that takes. */
export const slowedTo = (much: number): number =>
  much > 0 ? SLOW_BY[0] - (SLOW_BY[0] - SLOW_BY[1]) * much : 1;
export const heldFor = (speed: number): number =>
  Math.min(1, Math.max(0.05, (SLOW_BY[0] - speed) / (SLOW_BY[0] - SLOW_BY[1])));

export type PadsOptions = {
  decks: readonly [Deck, Deck];
  strips: readonly [Strip, Strip];
  now: () => number;
  /** Lays something over a deck's knobs, or takes it away. */
  lay: (deck: 0 | 1, name: Pad, held: Held | null) => void;
  onChange?: () => void;
};

export type Pads = {
  /** How much of each is on, 0 to 1. */
  on(deck: 0 | 1): Readonly<Record<Pad, number>>;
  /** Does it stay without a hand on it? */
  stays(deck: 0 | 1, pad: Pad): boolean;
  /**
   * `ago`: how many seconds before this call the finger really moved. A page that
   * was busy hears of it late, and a tap must not become a hold for that.
   */
  press(deck: 0 | 1, pad: Pad, ago?: number): void;
  release(deck: 0 | 1, pad: Pad, ago?: number): void;
  /** Put one on for good, by so much; 0 takes it off. */
  set(deck: 0 | 1, pad: Pad, much: number): void;
  /** All off. With `fresh` a new record lies there, which nothing has pulled down yet. */
  clear(deck: 0 | 1, fresh?: boolean): void;
  /** Call on every frame: it moves what takes time. */
  tick(): void;
};

type One = { much: number; stays: boolean; since: number; was: boolean };

export function createPads(o: PadsOptions): Pads {
  const all = [0, 1].map(
    () =>
      Object.fromEntries(
        PADS.map((p) => [p, { much: 0, stays: false, since: 0, was: false }]),
      ) as Record<Pad, One>,
  ) as [Record<Pad, One>, Record<Pad, One>];
  /** What a pad gives when nobody said how much; the hand's last amount after that. */
  const usual = [0, 1].map(
    () => Object.fromEntries(PADS.map((p) => [p, 0.6])) as Record<Pad, number>,
  ) as [Record<Pad, number>, Record<Pad, number>];
  const pull = [0, 1].map(() => ({ now: 1, to: 1, at: 0 })) as [
    { now: number; to: number; at: number },
    { now: number; to: number; at: number },
  ];

  /** The beat to cut to: the deck's own if a machine keeps it, else the other's, else a middling one. */
  function pace(i: 0 | 1): { every: number; at: number } {
    const soon = o.now() + 0.03;
    for (const d of [o.decks[i], o.decks[i ? 0 : 1]] as const) {
      const g = d.grid();
      const s = d.state();
      if (!g || !s.playing || !((g.steady ?? 0) >= 0.6) || !s.bpm) continue;
      const beat = 60 / s.bpm;
      const place = d.positionAt(soon);
      const speed = s.bpm / g.bpm;
      const one = nextBar(g, place);
      const bar = (one - place) / (speed || 1);
      // the grid goes on in both directions: the nearest half beat after now
      return { every: beat / 2, at: soon + (bar % (beat / 2)) };
    }
    return { every: 0.28, at: soon };
  }

  function apply(i: 0 | 1, pad: Pad) {
    const { much } = all[i][pad];
    const sound = SOUND[pad];
    if (sound) o.lay(i, pad, much ? sound(much) : null);
    else if (pad === "chop")
      o.strips[i].chop(much ? { ...pace(i), closed: 0.35 + 0.4 * much } : null);
    else if (pad === "stutter")
      o.decks[i].roll(much ? (much > 0.8 ? 0.125 : much > 0.55 ? 0.25 : much > 0.3 ? 0.5 : 1) : 0);
    else if (pad === "slow") pull[i].to = slowedTo(much);
    o.onChange?.();
  }
  function put(i: 0 | 1, pad: Pad, much: number, stays: boolean) {
    const one = all[i][pad];
    const changed = one.much !== much;
    one.much = much;
    one.stays = stays && much > 0;
    if (changed) apply(i, pad);
    else o.onChange?.();
  }

  return {
    on: (i) => Object.fromEntries(PADS.map((p) => [p, all[i][p].much])) as Record<Pad, number>,
    stays: (i, pad) => all[i][pad].stays,
    press(i, pad, ago = 0) {
      const one = all[i][pad];
      one.since = o.now() - ago;
      one.was = one.stays;
      put(i, pad, one.much || usual[i][pad], one.stays);
    },
    release(i, pad, ago = 0) {
      const one = all[i][pad];
      if (!one.much) return;
      const tapped = o.now() - ago - one.since < TAP;
      if (tapped && !one.was) put(i, pad, one.much, true);
      else put(i, pad, 0, false);
    },
    set(i, pad, much) {
      const v = Math.min(1, Math.max(0, much));
      if (v) usual[i][pad] = v;
      put(i, pad, v, true);
    },
    clear(i, fresh = false) {
      for (const p of PADS) if (all[i][p].much) put(i, p, 0, false);
      if (fresh) pull[i].now = 1;
    },
    tick() {
      const t = o.now();
      for (const i of [0, 1] as const) {
        const p = pull[i];
        const by = Math.min(0.1, Math.max(0, t - p.at));
        p.at = t;
        if (p.now === p.to) continue;
        const step = (by / SLOW_IN) * 0.3;
        p.now = Math.abs(p.to - p.now) <= step ? p.to : p.now + Math.sign(p.to - p.now) * step;
        o.decks[i].drag(p.now);
      }
    },
  };
}
