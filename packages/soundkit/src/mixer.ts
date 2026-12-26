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
import { equalPower, handBlendSeconds, planMix, transition } from "./mix.js";
import { seeded } from "./order.js";
import type { AudioLike } from "./player.js";

/** Drive distorts, echo repeats in time, space puts it in a great room. Each 0–1. */
export const EFFECTS = ["drive", "echo", "space"] as const;
export type Effect = (typeof EFFECTS)[number];
/** What moves by itself: a comb that wanders through the sound, from side to side, an unsteady tape. */
export const MOTIONS = ["swirl", "sway", "wobble"] as const;
export type Motion = (typeof MOTIONS)[number];

export type DeckOutput = {
  /** 0–1, already on the constant-power curve. */
  gain(v: number): void;
  /** -1 (only the low end) to 1 (only the high end), 0 is untouched. */
  tone?(v: number): void;
  effect?(name: Effect, amount: number): void;
  /** The echo falls on this tempo. */
  tempo?(bpm: number): void;
};

export type DeckState = {
  track: Track | null;
  playing: boolean;
  position: number;
  duration: number;
  tone: number;
  rate: number;
  /** Pitch goes with the speed, as on a record. */
  vinyl: boolean;
  effects: Readonly<Record<Effect, number>>;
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
  /** Speed, 0.7–1.3. */
  setRate(i: 0 | 1, v: number): void;
  setVinyl(i: 0 | 1, on: boolean): void;
  setEffect(i: 0 | 1, name: Effect, amount: number): void;
  /** What the echoes keep time with. */
  setTempo(bpm: number): void;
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
  const vinyl: [boolean, boolean] = [false, false];
  const effects = [0, 1].map(() => ({ drive: 0, echo: 0, space: 0 })) as [
    Record<Effect, number>,
    Record<Effect, number>,
  ];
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
    const a = o.audio[i] as AudioLike & {
      playbackRate?: number;
      defaultPlaybackRate?: number;
      preservesPitch?: boolean;
    };
    a.preservesPitch = !vinyl[i];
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
  function blend(planned?: number) {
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
    // into silence the next simply begins
    const seconds = a && !o.audio[from].paused ? (planned ?? handBlendSeconds(a, b)) : 0.3;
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
        applyFader();
        if (k < 1) {
          emit("time");
          frame(tick);
          return;
        }
        moving = false;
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
      if (how?.kind === "breath") rest(how.seconds, () => blend());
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
      if (leaves - a.currentTime <= how.seconds * rate[i]) blend(how.seconds);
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
      vinyl: vinyl[i],
      effects: { ...effects[i] },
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
      rate[i] = clamp(v, 0.7, 1.3);
      applyRate(i);
      emit("change");
    },
    setVinyl(i, on) {
      vinyl[i] = on;
      applyRate(i);
      emit("change");
    },
    setEffect(i, name, v) {
      effects[i][name] = clamp(v, 0, 1);
      o.out[i].effect?.(name, effects[i][name]);
      emit("change");
    },
    setTempo(bpm) {
      o.out[0].tempo?.(bpm);
      o.out[1].tempo?.(bpm);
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
    blend: () => blend(),
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
}

/**
 * A deck's way out on a page: element → low cut and high cut → drive → gain → `to`,
 * with an echo and a room beside it. Both hang after the gain, so their tails
 * ring on when the deck is faded out; neither is built until it is asked for.
 * An element can feed one graph only, once, so make its deck once and keep it.
 */
export function webAudioDeck(ctx: AudioContext, el: HTMLMediaElement, to: AudioNode): DeckOutput {
  return webStrip(ctx, ctx.createMediaElementSource(el), to);
}

export type Band = "low" | "mid" | "high";
/** A deck's channel on a desk: what `webAudioDeck` has, an equaliser, and a way to the headphones. */
export type Strip = Required<DeckOutput> & {
  /** -1 takes the band away, 0 leaves it as recorded, 1 lifts it a little. */
  eq(band: Band, v: number): void;
  /** Heard in the headphones whatever the faders say. Needs `listenTo`. */
  listen(on: boolean): void;
  /**
   * Cut the sound open and shut in time: every so many seconds it is let
   * through, from a moment of the clock on; `closed` is the share of each that
   * is silent. It gives a held chord a pulse. `null` leaves it open.
   */
  chop(o: { every: number; at: number; closed: number } | null): void;
  /** Let the sound move by itself, by 0 to 1. */
  motion(name: Motion, amount: number): void;
};

/**
 * The same way out for any source of sound: a deck that plays a decoded
 * recording through a stretcher, a microphone, a drum machine. With `listenTo`
 * the sound is also sent there from before the fader, to be heard ahead in
 * headphones.
 */
export function webStrip(
  ctx: AudioContext,
  source: AudioNode,
  to: AudioNode,
  listenTo?: AudioNode,
): Strip {
  const band = (type: BiquadFilterType, hz: number) => {
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = hz;
    if (type === "peaking") f.Q.value = 0.7;
    return f;
  };
  const eq = {
    low: band("lowshelf", 220),
    mid: band("peaking", 1000),
    high: band("highshelf", 4200),
  };
  const low = ctx.createBiquadFilter();
  const high = ctx.createBiquadFilter();
  const gain = ctx.createGain();
  low.type = "lowpass";
  high.type = "highpass";
  low.frequency.value = 20000;
  high.frequency.value = 20;
  gain.gain.value = 0;
  const drive = ctx.createWaveShaper(); // without a curve it passes everything through
  const shutter = ctx.createGain(); // open, until something chops
  source.connect(eq.low).connect(eq.mid).connect(eq.high).connect(low);
  low.connect(high).connect(drive).connect(shutter).connect(gain).connect(to);
  let chopping: AudioBufferSourceNode | null = null;
  const ahead = listenTo ? ctx.createGain() : null;
  if (ahead && listenTo) {
    ahead.gain.value = 0;
    drive.connect(ahead).connect(listenTo);
  }
  let echo: { send: AudioParam; time: AudioParam } | null = null;
  let space: AudioParam | null = null;
  let echoTime = 0.4;
  function makeEcho() {
    const send = ctx.createGain();
    const delay = ctx.createDelay(1.6);
    const back = ctx.createGain();
    const soft = ctx.createBiquadFilter(); // each repeat a little duller, as in a real place
    send.gain.value = 0;
    delay.delayTime.value = echoTime;
    back.gain.value = 0.5;
    soft.type = "lowpass";
    soft.frequency.value = 2600;
    gain.connect(send).connect(delay).connect(soft).connect(to);
    soft.connect(back).connect(delay);
    return { send: send.gain, time: delay.delayTime };
  }
  function makeSpace() {
    const send = ctx.createGain();
    const room = ctx.createConvolver();
    const seconds = 3.2;
    const buffer = ctx.createBuffer(2, Math.ceil(ctx.sampleRate * seconds), ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = buffer.getChannelData(c);
      for (let i = 0; i < d.length; i++)
        d[i] = (seeded(i * 2 + c + 1) * 2 - 1) * Math.pow(1 - i / d.length, 3.2);
    }
    room.buffer = buffer;
    send.gain.value = 0;
    gain.connect(send).connect(room).connect(to);
    return send.gain;
  }
  /** Something that swings slowly around where a value stands, by `depth`. */
  const swing = (hz: number, ...into: AudioParam[]) => {
    const o = ctx.createOscillator();
    const depth = ctx.createGain();
    o.frequency.value = hz;
    depth.gain.value = 0;
    o.connect(depth);
    for (const p of into) depth.connect(p);
    o.start();
    return { hz: o.frequency, depth: depth.gain };
  };
  /** The sound as it is and the same sound changed, side by side, and how much of each. */
  function beside(from: AudioNode, first: AudioNode, last: AudioNode) {
    const dry = ctx.createGain();
    const wet = ctx.createGain();
    const on = ctx.createGain();
    wet.gain.value = 0;
    from.connect(dry).connect(on);
    from.connect(first);
    last.connect(wet).connect(on);
    return { on, dry: dry.gain, wet: wet.gain };
  }
  let swayHz = 0.25;
  function makeMotions() {
    // a tape: a line of delay whose length is never quite the same
    const line = ctx.createDelay(0.05);
    line.delayTime.value = 0.009;
    const tape = beside(drive, line, line);
    // a phaser: six turns of the wave, which take notches out of the sound, and the notches wander
    const turns = Array.from({ length: 6 }, () => {
      const f = ctx.createBiquadFilter();
      f.type = "allpass";
      f.frequency.value = 900;
      f.Q.value = 0.6;
      return f;
    });
    turns.reduce((x, y) => (x.connect(y), y));
    const comb = beside(tape.on, turns[0] as AudioNode, turns[5] as AudioNode);
    const side = ctx.createStereoPanner();
    // a recording of one channel is put on both first: it would be quieter otherwise, even in the middle
    side.channelCountMode = "explicit";
    // spliced in at one stroke: at rest all of it lets the sound through as it is
    drive.disconnect(shutter);
    comb.on.connect(side).connect(shutter);
    return {
      tape,
      comb,
      wow: swing(0.62, line.delayTime).depth,
      flutter: swing(5.4, line.delayTime).depth,
      wander: swing(0.17, ...turns.map((f) => f.detune)).depth,
      round: swing(swayHz, side.pan),
    };
  }
  let motions: ReturnType<typeof makeMotions> | null = null;
  const moved: Record<Motion, number> = { swirl: 0, sway: 0, wobble: 0 };
  // a short glide, so a moved control is heard as movement and not as clicks
  const glide = (p: AudioParam, v: number) => p.setTargetAtTime(v, ctx.currentTime, 0.02);
  return {
    gain: (v) => glide(gain.gain, v),
    // a band turned all the way down is gone (-36 dB), turned up it is lifted by 6 dB: the way of DJ desks
    eq: (b, v) => glide(eq[b].gain, v < 0 ? Math.max(-1, v) * 36 : Math.min(1, v) * 6),
    listen: (on) => void (ahead && glide(ahead.gain, on ? 1 : 0)),
    chop(c) {
      chopping?.stop();
      chopping?.disconnect();
      chopping = null;
      if (!c) return;
      // one round of the shutter as sound, played in a loop into the gain: it cannot fall out of time
      const n = Math.max(64, Math.round(c.every * ctx.sampleRate));
      const buffer = ctx.createBuffer(1, n, ctx.sampleRate);
      const d = buffer.getChannelData(0);
      const open = Math.round(n * (1 - c.closed));
      const soft = Math.min(open, Math.round(0.006 * ctx.sampleRate));
      for (let i = 0; i < n; i++)
        d[i] =
          i < soft ? i / soft - 1 : i < open - soft ? 0 : i < open ? (open - i) / soft - 1 : -1;
      const s = ctx.createBufferSource();
      s.buffer = buffer;
      s.loop = true;
      s.connect(shutter.gain);
      s.start(Math.max(c.at, ctx.currentTime));
      chopping = s;
    },
    tone(v) {
      glide(low.frequency, v < 0 ? 20000 * Math.pow(0.01, -v) : 20000); // down to 200 Hz
      glide(high.frequency, v > 0 ? 20 * Math.pow(200, v) : 20); // up to 4 kHz
    },
    effect(name, amount) {
      if (name === "drive") {
        drive.curve = amount > 0 ? driveCurve(amount) : null;
        drive.oversample = amount > 0 ? "2x" : "none";
      } else if (name === "echo") {
        if (!echo && amount > 0) echo = makeEcho();
        if (echo) glide(echo.send, amount * 0.7);
      } else {
        if (!space && amount > 0) space = makeSpace();
        if (space) glide(space, amount * 0.9);
      }
    },
    motion(name, amount) {
      if (moved[name] === amount) return;
      moved[name] = amount;
      const m = (motions ??= makeMotions());
      if (name === "sway") glide(m.round.depth, Math.min(1, amount * 1.1));
      else if (name === "wobble") {
        // up to a third of a semitone, like a tape that was left in the sun
        glide(m.tape.dry, amount ? 0 : 1);
        glide(m.tape.wet, amount ? 1 : 0);
        glide(m.wow, 0.0055 * amount);
        glide(m.flutter, 0.00016 * amount);
      } else {
        const both = Math.min(1, amount * 1.5);
        glide(m.comb.dry, 1 - 0.28 * both);
        glide(m.comb.wet, 0.72 * both);
        glide(m.wander, amount ? 1900 : 0);
      }
    },
    tempo(bpm) {
      echoTime = Math.min(1.5, 45 / bpm);
      if (echo) glide(echo.time, echoTime);
      swayHz = Math.min(0.6, bpm / 480); // there and back in eight beats
      if (motions) glide(motions.round.hz, swayHz);
    },
  };
}

/** A soft bend of the wave: louder parts are pressed flat, which adds overtones. Evened out, so more drive is not simply more loud. */
export function driveCurve(amount: number): Float32Array<ArrayBuffer> {
  const n = 1025;
  const k = 1 + Math.min(1, Math.max(0, amount)) * 24;
  const c = new Float32Array(new ArrayBuffer(n * 4));
  const even = 1 / (Math.tanh(k) * (1 + amount * 0.9));
  for (let i = 0; i < n; i++) c[i] = Math.tanh(k * ((i / (n - 1)) * 2 - 1)) * even;
  return c;
}
