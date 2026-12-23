/**
 * Two decks and a crossfader, with no markup.
 *
 * Each deck is an audio element; what is heard of it goes through a
 * `DeckOutput`, because iOS ignores an element's own `volume`: on a page use
 * `webAudioDeck`, in a test a plain object. By hand, a person loads, plays,
 * seeks and moves the fader. With `setAuto(true)` the mixer does it: as the
 * piece on air nears its end, the next of the set starts on the other deck and
 * the fader travels, for as long as their keys can stand each other. Touching
 * the fader takes over at once: a person's hand always wins.
 */
import type { Track } from "./catalogue.js";
import { steadyFrame } from "./frame.js";
import { equalPower, planMix, transition } from "./mix.js";
import type { AudioLike } from "./player.js";

export type DeckOutput = {
  /** 0–1, already on the constant-power curve. */
  gain(v: number): void;
  /** -1 (only the low end) to 1 (only the high end), 0 is untouched. */
  tone?(v: number): void;
};

export type DeckState = {
  track: Track | null;
  playing: boolean;
  position: number;
  duration: number;
  tone: number;
  rate: number;
};

export type MixerEvent = "change" | "time" | "error";

export type MixerOptions = {
  audio: readonly [AudioLike, AudioLike];
  out: readonly [DeckOutput, DeckOutput];
  src: (t: Track) => string;
  /** The loudest a deck gets. Default 0.8, so two together do not clip. */
  level?: number;
  frame?: (cb: (now: number) => void) => unknown;
  clock?: () => number;
};

export type Mixer = {
  deck(i: 0 | 1): DeckState;
  /** 0 = only deck 0, 1 = only deck 1. */
  fader(): number;
  /** The deck the fader leans to. */
  onAir(): 0 | 1;
  auto(): boolean;
  /** Is the mixer moving the fader itself right now? */
  blending(): boolean;
  /** What auto-mix plays next, in order. */
  upcoming(): Track[];
  load(i: 0 | 1, t: Track): void;
  play(i: 0 | 1): Promise<void>;
  pause(i: 0 | 1): void;
  stop(): void;
  seek(i: 0 | 1, seconds: number): void;
  setFader(x: number): void;
  setTone(i: 0 | 1, v: number): void;
  /** Speed, 0.9–1.1. */
  setRate(i: 0 | 1, v: number): void;
  /** A set in its own order (a playlist): auto-mix plays exactly this, then stops planning. */
  setList(tracks: readonly Track[]): void;
  /** The pieces to mix from. The set is planned from the piece on air. */
  setPool(tracks: readonly Track[]): void;
  setAuto(on: boolean): void;
  /** Blend into the other deck now: into what is loaded there, or into the next of the set. */
  blend(): void;
  subscribe(fn: (e: MixerEvent) => void): () => void;
};

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export function createMixer(o: MixerOptions): Mixer {
  const level = o.level ?? 0.8;
  const clock = o.clock ?? (() => performance.now());
  const frame = o.frame ?? steadyFrame(clock);
  const tracks: [Track | null, Track | null] = [null, null];
  const cued: [boolean, boolean] = [false, false]; // put there by hand and not yet on air: it goes before the set
  const tone: [number, number] = [0, 0];
  const rate: [number, number] = [1, 1];
  let x = 0;
  let auto = false;
  let pool: Track[] = [];
  let set: Track[] = [];
  let fixed = false; // the set is a playlist: played as it is, not planned
  let run = 0; // the blend under way; a newer number ends the older one
  let moving = false;

  const listeners = new Set<(e: MixerEvent) => void>();
  const emit = (e: MixerEvent) => listeners.forEach((fn) => fn(e));
  const air = (): 0 | 1 => (x > 0.5 ? 1 : 0);
  const other = (i: 0 | 1): 0 | 1 => (i ? 0 : 1);
  const length = (i: 0 | 1) => {
    const d = o.audio[i].duration;
    return Number.isFinite(d) && d > 0 ? d : (tracks[i]?.seconds ?? 0);
  };

  function applyFader() {
    const g = equalPower(x);
    o.out[0].gain(g[0] * level);
    o.out[1].gain(g[1] * level);
  }
  const overlap = () => applyFader();
  /** Out in the first half, silence, then the next at full: it was held at its beginning meanwhile. */
  function breath(from: 0 | 1, k: number) {
    const to = other(from);
    o.out[from].gain(k < 0.5 ? level * Math.cos(k * Math.PI) : 0);
    o.out[to].gain(k < 0.8 ? 0 : level);
    if (k < 0.8) o.audio[to].currentTime = 0;
  }
  /** Hold the quiet, unless somebody does something meanwhile. */
  function rest(seconds: number, then: () => void) {
    const id = ++run;
    const t0 = clock();
    moving = true;
    const tick = (n: number) => {
      if (id !== run) return;
      if (n - t0 < seconds * 1000) return void frame(tick);
      moving = false;
      then();
    };
    frame(tick);
  }
  function halt() {
    run++;
    moving = false;
  }
  /** Plan the rest of the set from what is on air, leaving out what is loaded. */
  function replan() {
    if (fixed) return;
    const now = tracks[air()];
    if (!now) {
      set = planMix(pool);
      return;
    }
    set = planMix([now, ...pool.filter((t) => t.id !== now.id)], { from: now.id }).slice(1);
  }
  function load(i: 0 | 1, t: Track) {
    if (moving) halt();
    const a = o.audio[i];
    a.pause();
    tracks[i] = t;
    a.src = o.src(t);
    applyRate(i);
    emit("change");
  }
  function applyRate(i: 0 | 1) {
    // loading a file resets playbackRate to defaultPlaybackRate, so both are set
    const a = o.audio[i] as AudioLike & { playbackRate?: number; defaultPlaybackRate?: number };
    a.defaultPlaybackRate = rate[i];
    a.playbackRate = rate[i];
  }
  /** Resolves to whether the deck is really playing. */
  async function start(i: 0 | 1): Promise<boolean> {
    if (!tracks[i]) return false;
    applyFader();
    try {
      await o.audio[i].play();
    } catch {
      emit("error");
      return false;
    }
    emit("change");
    return true;
  }
  /** What a blend would bring in on deck `to`. */
  const incoming = (to: 0 | 1): Track | null =>
    cued[to] || !o.audio[to].paused ? tracks[to] : (set[0] ?? null);
  function blend() {
    if (moving) return;
    const from = air();
    const to = other(from);
    const a = tracks[from];
    if (!set.length) replan();
    const b = incoming(to);
    if (!b) return;
    if (b !== tracks[to]) load(to, b);
    set = set.filter((t) => t.id !== b.id);
    cued[to] = false;
    const how = a && !o.audio[from].paused ? transition(a, b) : null;
    // asked for by hand in the middle of a piece, a breath is a quick fade out and then the next
    const seconds = how?.kind === "blend" ? how.seconds : how ? 2.5 : 0.5;
    const curve = how?.kind === "breath" ? breath : overlap;
    const x0 = x;
    const id = ++run;
    moving = true;
    void start(to).then((ok) => {
      if (id !== run) return;
      if (!ok) {
        // a file that will not play is passed over, never faded into; the set only gets shorter, so this ends
        moving = false;
        if (auto && set.length) blend();
        else emit("change");
        return;
      }
      const t0 = clock();
      const tick = (n: number) => {
        if (id !== run) return;
        const k = clamp((n - t0) / (seconds * 1000), 0, 1);
        x = x0 + (to - x0) * k;
        curve(from, k);
        if (k < 1) {
          emit("time");
          frame(tick);
          return;
        }
        moving = false;
        applyFader();
        o.audio[from].pause();
        if (auto && !set.length) replan();
        emit("change");
      };
      frame(tick);
    });
    emit("change");
  }

  ([0, 1] as const).forEach((i) => {
    const a = o.audio[i];
    a.addEventListener("play", () => emit("change"));
    a.addEventListener("pause", () => emit("change"));
    a.addEventListener("error", () => {
      if (tracks[i]) emit("error");
    });
    a.addEventListener("loadedmetadata", () => emit("time"));
    a.addEventListener("ended", () => {
      if (!auto || i !== air() || moving) return emit("change");
      const here = tracks[i];
      const nextUp = incoming(other(i));
      const how = here && nextUp ? transition(here, nextUp) : null;
      if (how?.kind === "breath") rest(how.seconds, blend);
      else blend();
    });
    a.addEventListener("timeupdate", () => {
      emit("time");
      if (!auto || moving || i !== air() || a.paused) return;
      const here = tracks[i];
      const nextUp = incoming(other(i));
      if (!here || !nextUp) return;
      const how = transition(here, nextUp);
      // a blend begins so that it is over when the music leaves; a breath waits for the end itself
      if (how.kind === "breath") return;
      const leaves = Math.min(length(i), here.sound?.to ?? Infinity);
      if (leaves - a.currentTime <= how.seconds * rate[i]) blend();
    });
  });
  applyFader();

  return {
    deck: (i) => ({
      track: tracks[i],
      playing: !!tracks[i] && !o.audio[i].paused,
      position: tracks[i] ? o.audio[i].currentTime : 0,
      duration: length(i),
      tone: tone[i],
      rate: rate[i],
    }),
    fader: () => x,
    onAir: air,
    auto: () => auto,
    blending: () => moving,
    upcoming: () => set.slice(),
    load(i, t) {
      load(i, t);
      cued[i] = i !== air();
      if (i === air() && !fixed) replan();
      else set = set.filter((s) => s.id !== t.id);
      emit("change");
    },
    play(i) {
      if (moving) halt();
      return start(i).then(() => {});
    },
    pause: (i) => {
      if (moving) halt();
      o.audio[i].pause();
    },
    stop() {
      halt();
      auto = false;
      o.audio[0].pause();
      o.audio[1].pause();
      emit("change");
    },
    seek(i, s) {
      if (!tracks[i]) return;
      o.audio[i].currentTime = clamp(s, 0, Math.max(0, length(i) - 0.5));
      emit("time");
    },
    setFader(v) {
      halt();
      x = clamp(v, 0, 1);
      applyFader();
      emit("change");
    },
    setTone(i, v) {
      tone[i] = clamp(v, -1, 1);
      o.out[i].tone?.(tone[i]);
      emit("change");
    },
    setRate(i, v) {
      rate[i] = clamp(v, 0.9, 1.1);
      applyRate(i);
      emit("change");
    },
    setList(p) {
      pool = p.slice();
      fixed = true;
      const now = tracks[air()];
      const at = now ? pool.findIndex((t) => t.id === now.id) : -1;
      set = pool.slice(at + 1);
      emit("change");
    },
    setPool(p) {
      pool = p.slice();
      fixed = false;
      replan();
      emit("change");
    },
    setAuto(on) {
      auto = on;
      if (on) {
        if (!set.length) replan();
        const i = air();
        if (o.audio[i].paused) {
          if (!tracks[i]) {
            const first = set.shift();
            if (first) load(i, first);
          }
          void start(i);
        }
      }
      emit("change");
    },
    blend,
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
}

/**
 * A deck's way out on a page: element → low cut and high cut → gain → `to`.
 * An element can feed one graph only, once, so make its deck once and keep it.
 */
export function webAudioDeck(ctx: AudioContext, el: HTMLMediaElement, to: AudioNode): DeckOutput {
  const source = ctx.createMediaElementSource(el);
  const low = ctx.createBiquadFilter();
  const high = ctx.createBiquadFilter();
  const gain = ctx.createGain();
  low.type = "lowpass";
  high.type = "highpass";
  low.frequency.value = 20000;
  high.frequency.value = 20;
  gain.gain.value = 0;
  source.connect(low).connect(high).connect(gain).connect(to);
  // a short glide, so a moved control is heard as movement and not as clicks
  const glide = (p: AudioParam, v: number) => p.setTargetAtTime(v, ctx.currentTime, 0.02);
  return {
    gain: (v) => glide(gain.gain, v),
    tone(v) {
      glide(low.frequency, v < 0 ? 20000 * Math.pow(0.01, -v) : 20000); // down to 200 Hz
      glide(high.frequency, v > 0 ? 20 * Math.pow(200, v) : 20); // up to 4 kHz
    },
  };
}
