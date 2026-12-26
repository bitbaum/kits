/**
 * The transport of a project: play it, change it while it plays, loop a part,
 * and record what is played by hand on top.
 *
 * The clock of the audio context is the only clock. A timer looks a little way
 * ahead and puts in what begins there; whatever is changed is heard from the
 * next look on, and what already sounds goes on.
 */
import type { Drum } from "./beat.js";
import {
  LIMITS,
  addTrack,
  freshId,
  quantise,
  withTrack,
  type Clip,
  type Hit,
  type Knob,
  type Move,
  type Project,
  type Recipe,
  type StudioNote,
} from "./project.js";
import {
  notesNeeded,
  openStage,
  soundKey,
  soundsInTime,
  type Samples,
  type Sounds,
  type Stage,
} from "./stage.js";

export type StudioOptions = {
  /**
   * Makes a sound: `makeSound` in a worker, with the seconds of the recording it
   * needs (`takesFrom`).
   */
  make: (recipe: Recipe, bpm: number) => Promise<Samples>;
  context?: () => AudioContext;
  /** Where it goes. Default the speakers. */
  to?: (ctx: AudioContext) => AudioNode;
};
export type StudioState = {
  playing: boolean;
  /** Sounds still being made, as "3 of 7"; null when all are there. */
  making: { done: number; of: number } | null;
  recording: boolean;
  loop: { from: number; to: number } | null;
  metronome: boolean;
};

/** What was played by hand, in beats of the piece. */
export type Take = {
  from: number;
  to: number;
  hits: Record<string, Hit[]>;
  notes: Record<string, StudioNote[]>;
  moves: Record<string, Partial<Record<Knob | "gain", Move[]>>>;
};
export const emptyTake = (at: number): Take => ({
  from: at,
  to: at,
  hits: {},
  notes: {},
  moves: {},
});

/**
 * Put a take into the project. Each track gets one clip over the bars that were
 * played, over what was there; knobs that were moved keep their movement.
 * `grid` in beats, 0 leaves everything as played.
 */
export function layDown(p: Project, take: Take, o: { grid?: number; much?: number } = {}): Project {
  const grid = o.grid ?? 0.25;
  const tidy = <T extends { at: number }>(l: readonly T[], loop: number) =>
    grid ? quantise(l, grid, loop, o.much ?? 0.85) : l.map((x) => ({ ...x }));
  let next = p;
  const place = (
    id: string,
    times: readonly number[],
    make: (at: number, beats: number) => Clip,
  ) => {
    const first = Math.min(...times);
    const last = Math.max(...times);
    const at = Math.floor((first + grid / 2) / p.metre) * p.metre;
    const beats = Math.max(p.metre, Math.ceil((last - at + 0.01) / p.metre) * p.metre);
    next = withTrack(next, id, (t) => ({ ...t, clips: [...t.clips, make(at, beats)] }));
    next = { ...next, beats: Math.min(LIMITS.beats, Math.max(next.beats, at + beats)) };
  };
  for (const [id, hits] of Object.entries(take.hits))
    if (hits.length)
      place(
        id,
        hits.map((h) => h.at),
        (at, beats) => ({
          id: freshId("c"),
          kind: "drums",
          at,
          beats,
          loop: beats,
          hits: tidy(
            hits.map((h) => ({ ...h, at: Math.max(0, h.at - at) })),
            beats,
          ).sort((a, b) => a.at - b.at),
        }),
      );
  for (const [id, notes] of Object.entries(take.notes))
    if (notes.length)
      place(
        id,
        notes.map((n) => n.at),
        (at, beats) => ({
          id: freshId("c"),
          kind: "notes",
          at,
          beats,
          loop: beats,
          notes: tidy(
            notes.map((n) => ({ ...n, at: Math.max(0, n.at - at) })),
            beats,
          ).sort((a, b) => a.at - b.at),
        }),
      );
  for (const [id, moves] of Object.entries(take.moves))
    next = withTrack(next, id, (t) => {
      const all = { ...t.moves };
      for (const [k, l] of Object.entries(moves) as [Knob | "gain", Move[]][]) {
        if (!l.length) continue;
        const a = (l[0] as Move).at;
        const z = (l[l.length - 1] as Move).at;
        const was = k === "gain" ? t.gain : t.fx[k];
        const old = all[k]?.length ? (all[k] as Move[]) : [{ at: 0, to: was }];
        const before = old.filter((m) => m.at < a);
        const held = before[before.length - 1]?.to ?? was;
        all[k] = [
          ...before,
          { at: Math.max(0, a - 0.01), to: held },
          ...thinned(l),
          ...old.filter((m) => m.at > z),
        ];
      }
      return { ...t, moves: all };
    });
  return next;
}
/** A hand on a knob gives hundreds of points; those on a straight line say nothing. */
export function thinned(l: readonly Move[], within = 0.012): Move[] {
  if (l.length < 3) return l.slice();
  const a = l[0] as Move;
  const z = l[l.length - 1] as Move;
  let far = 0;
  let at = 0;
  l.forEach((m, i) => {
    const line = a.to + ((z.to - a.to) * (m.at - a.at)) / (z.at - a.at || 1);
    if (Math.abs(m.to - line) > far) {
      far = Math.abs(m.to - line);
      at = i;
    }
  });
  if (far <= within) return [a, z];
  return [...thinned(l.slice(0, at + 1), within).slice(0, -1), ...thinned(l.slice(at), within)];
}

/** A recorded voice or instrument as a clip of its own track. */
export function addRecording(
  p: Project,
  o: { source: string; name: string; seconds: number; at: number },
): Project {
  const id = freshId("s");
  const beats = Math.max(0.25, (o.seconds * p.bpm) / 60);
  return addTrack(
    {
      ...p,
      sounds: {
        ...p.sounds,
        [id]: {
          name: o.name,
          source: o.source,
          semitones: 0,
          make: "take",
          from: 0,
          seconds: o.seconds,
        },
      },
    },
    {
      name: o.name,
      role: "mine",
      clips: [
        {
          id: freshId("c"),
          kind: "sound",
          sound: id,
          at: Math.max(0, o.at),
          beats: Math.min(beats, LIMITS.beats),
          from: 0,
          gain: 1,
          in: 0.02,
          out: 0.05,
        },
      ],
    },
  );
}

export function createStudio(o: StudioOptions) {
  let ctx: AudioContext | null = null;
  let stage: Stage | null = null;
  let project: Project | null = null;
  let playing = false;
  let origin = 0; // the clock's time of beat 0
  let at = 0; // where it stands while it does not play
  let put = 0; // up to which beat everything is in
  let joining = false;
  let loop: { from: number; to: number } | null = null;
  let turn: { origin: number; at: number } | null = null; // the next round of a loop, already laid out
  let timer: ReturnType<typeof setInterval> | undefined;
  let making: StudioState["making"] = null;
  let metronome = false;
  let take: Take | null = null;
  let wanted = 0;
  let coming: [string, Recipe][] = []; // what the project that was asked for last needs
  const made = new Map<string, Promise<AudioBuffer>>();
  const ready = new Map<string, AudioBuffer>();
  type Held = { track: string; note: number; at: number | null; loud: number; end: () => void };
  const held = new Map<string, Held>();
  const listeners = new Set<() => void>();
  const tell = () => listeners.forEach((f) => f());
  const beat = () => 60 / (project?.bpm ?? 100);
  /** Everything a project sounds with: its own sounds, and the notes its instruments need. */
  const needed = (p: Project): [string, Recipe][] => [
    ...Object.entries(p.sounds),
    ...notesNeeded(p),
  ];

  function context(): AudioContext {
    ctx ??= o.context?.() ?? new AudioContext({ latencyHint: "interactive" });
    return ctx;
  }

  function soundOf(r: Recipe, bpm: number): Promise<AudioBuffer> {
    const key = soundKey(r, bpm);
    let b = made.get(key);
    if (!b) {
      b = o.make(r, bpm).then((s) => {
        const c = context().createBuffer(
          Math.max(1, s.channels.length),
          Math.max(1, s.channels[0]?.length ?? 1),
          s.rate,
        );
        s.channels.forEach((d, i) => c.copyToChannel(d as Float32Array<ArrayBuffer>, i));
        ready.set(key, c);
        return c;
      });
      b.catch(() => made.delete(key));
      made.set(key, b);
      // tempos that were tried and left do not stay in memory for ever
      if (made.size > 96) {
        const keep = new Set(
          [...coming, ...(project ? needed(project) : [])].map(([, x]) => soundKey(x, bpm)),
        );
        for (const k of made.keys())
          if (made.size > 64 && k !== key && !keep.has(k)) {
            made.delete(k);
            ready.delete(k);
          }
      }
    }
    return b;
  }

  /** Every sound of a project; those that are there are not made again. */
  const soundsOf = async (p: Project): Promise<Sounds> =>
    new Map(
      await Promise.all(needed(p).map(async ([id, r]) => [id, await soundOf(r, p.bpm)] as const)),
    );

  /**
   * Take a project, or a changed one. Knobs, notes and cuts are heard at once;
   * when sounds have to be made first, the old state plays on until they are.
   *
   * With `from`, the beat it is heard from, only what sounds in the first seconds
   * from there has to be made first: the rest is made while it plays, and joins
   * in (`sounds()` is done when all of it is there, or says what went wrong).
   */
  async function set(next: Project, { from }: { from?: number } = {}): Promise<void> {
    const mine = ++wanted;
    const { list, first } = soundsInTime(next, from);
    coming = list;
    const waits = from === undefined ? list : list.slice(0, first);
    const isReady = ([, r]: [string, Recipe]) => ready.has(soundKey(r, next.bpm));
    /** Those that are there. */
    const there = (): Sounds =>
      new Map(
        list
          .filter(isReady)
          .map(([id, r]) => [id, ready.get(soundKey(r, next.bpm)) as AudioBuffer]),
      );
    if (!waits.every(isReady)) {
      making = { done: 0, of: waits.length };
      tell();
      let done = 0;
      try {
        await Promise.all(
          waits.map(async ([, r]) => {
            await soundOf(r, next.bpm);
            if (mine !== wanted) return;
            making = { done: ++done, of: waits.length };
            tell();
          }),
        );
      } finally {
        if (mine === wanted) making = null;
      }
    }
    if (mine !== wanted) return;
    const sounds = there();
    if (sounds.size < list.length)
      void Promise.all(list.map(([, r]) => soundOf(r, next.bpm))).then(
        () => {
          if (project !== next) return;
          stage?.set(next, there());
          joining = true;
        },
        () => {}, // `sounds()` tells whoever asks for all of it
      );
    const c = context();
    const here = position();
    const tempo = project !== null && project.bpm !== next.bpm;
    const other = project !== null && project.from !== next.from;
    project = next;
    if (loop && loop.from >= next.beats) loop = null;
    if (!stage) stage = openStage(c, o.to?.(c) ?? c.destination, next, sounds, { live: true });
    else stage.set(next, sounds);
    if (playing && (tempo || other)) start(Math.min(here, next.beats - 0.01));
    else {
      joining = true;
      if (!playing) at = Math.min(at, next.beats);
    }
    tell();
  }

  function start(from: number) {
    const c = context();
    stage?.hush();
    turn = null;
    origin = c.currentTime + 0.06 - from * beat();
    put = from;
    joining = true;
    look();
  }

  const ahead = () => (typeof document !== "undefined" && document.hidden ? 1.6 : 0.16);
  function look() {
    if (!playing || !stage || !project || !ctx) return;
    const now = ctx.currentTime;
    const s = beat();
    if (turn && now >= turn.at) {
      origin = turn.origin;
      turn = null;
    }
    const base = turn?.origin ?? origin;
    const until = (now + ahead() - base) / s;
    const end = loop ? loop.to : project.beats;
    if (until > put) {
      const to = Math.min(until, end);
      if (to > put) {
        stage.put(put, to, base, joining);
        if (metronome)
          for (let b = Math.ceil(put - 1e-6); b < to; b++)
            click(base + b * s, b % project.metre === 0);
        joining = false;
        put = to;
      }
      if (put >= end - 1e-6) {
        if (loop && !turn) {
          const again = base + (loop.to - loop.from) * s;
          turn = { origin: again, at: again + loop.from * s };
          put = loop.from;
          joining = true;
        } else if (!loop && now > base + end * s + 0.05) {
          if (take) stopRecording();
          pause();
          at = 0;
          tell();
        }
      }
    }
  }
  function click(when: number, one: boolean) {
    const c = context();
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.frequency.value = one ? 1760 : 1175;
    g.gain.setValueAtTime(0.16, Math.max(c.currentTime, when));
    g.gain.exponentialRampToValueAtTime(0.001, Math.max(c.currentTime, when) + 0.05);
    osc.connect(g).connect(c.destination);
    osc.start(Math.max(c.currentTime, when));
    osc.stop(Math.max(c.currentTime, when) + 0.06);
  }

  /** The beat that is heard now. */
  function position(): number {
    if (!playing || !ctx) return at;
    const b = (ctx.currentTime - (ctx.outputLatency || 0) - origin) / beat();
    return Math.max(0, Math.min(project?.beats ?? 0, b));
  }

  async function play(from = at): Promise<void> {
    if (!project || !stage) return;
    const c = context();
    if (c.state !== "running") await c.resume();
    if (from >= project.beats - 0.01) from = 0;
    if (loop && (from < loop.from || from >= loop.to)) from = loop.from;
    playing = true;
    clearInterval(timer);
    timer = setInterval(look, 30);
    start(from);
    tell();
  }
  function pause() {
    if (!playing) return;
    at = position();
    playing = false;
    clearInterval(timer);
    stage?.hush();
    tell();
  }
  function seek(to: number) {
    const b = Math.max(0, Math.min(to, (project?.beats ?? 0) - 0.01));
    if (playing) start(b);
    else at = b;
    tell();
  }

  // ---- by hand

  /** The beat a hand meant: what it answered was heard a little before the clock says. */
  const played = () => {
    const b = position();
    return loop ? loop.from + ((b - loop.from) % (loop.to - loop.from)) : b;
  };
  function strike(track: string, drum: Drum, loud = 0.85) {
    const c = context();
    if (c.state !== "running") void c.resume();
    stage?.strike(track, drum, loud, c.currentTime);
    if (take && playing) (take.hits[track] ??= []).push({ drum, at: played(), loud });
  }
  function press(track: string, note: number, loud = 0.8) {
    const c = context();
    if (c.state !== "running") void c.resume();
    release(track, note);
    const end = stage?.note(track, note, loud, c.currentTime) ?? (() => {});
    held.set(`${track} ${note}`, { track, note, at: take && playing ? played() : null, loud, end });
  }
  function release(track: string, note: number) {
    const h = held.get(`${track} ${note}`);
    held.delete(`${track} ${note}`);
    h?.end();
    if (!h || h.at === null || !take) return;
    const end = played();
    const beats = end > h.at ? end - h.at : 0.5;
    (take.notes[track] ??= []).push({ at: h.at, beats: Math.max(0.1, beats), note, loud: h.loud });
  }
  /** Turn a knob: heard at once, and remembered while recording. */
  function turnKnob(track: string, k: Knob | "gain", v: number) {
    if (take && playing) ((take.moves[track] ??= {})[k] ??= []).push({ at: position(), to: v });
  }
  /** Record from here, or from where it plays; one bar is counted in when it stood still. */
  async function record(): Promise<void> {
    if (!project) return;
    if (!playing) {
      const c = context();
      if (c.state !== "running") await c.resume();
      const bar = project.metre * beat();
      const go = c.currentTime + 0.1;
      for (let i = 0; i < project.metre; i++) click(go + i * beat(), i === 0);
      take = emptyTake(at);
      tell();
      const mine = take;
      await new Promise((r) => setTimeout(r, (go + bar - 0.06 - c.currentTime) * 1000));
      if (take !== mine) return; // it was stopped while it counted
      await play(at);
    } else take = emptyTake(position());
    tell();
  }
  /** Gives what was played; `layDown` puts it into the project. */
  function stopRecording(): Take | null {
    for (const h of [...held.values()]) release(h.track, h.note);
    const t = take;
    take = null;
    if (t) t.to = position();
    tell();
    return t;
  }

  return {
    set,
    play,
    pause,
    seek,
    toggle: () => (playing ? pause() : void play()),
    loop(range: { from: number; to: number } | null) {
      loop = range && range.to - range.from >= 0.5 ? range : null;
      if (playing) {
        const b = position();
        start(loop && (b < loop.from || b >= loop.to) ? loop.from : b);
      }
      tell();
    },
    metronome(on: boolean) {
      metronome = on;
      tell();
    },
    position,
    level: (track: string) => stage?.level(track) ?? 0,
    strike,
    press,
    release,
    turn: turnKnob,
    record,
    stopRecording,
    /** The sounds as they are now, for `renderProject`. */
    sounds: () => (project ? soundsOf(project) : Promise.resolve(new Map() as Sounds)),
    project: () => project,
    state: (): StudioState => ({ playing, making, recording: !!take, loop, metronome }),
    subscribe(f: () => void) {
      listeners.add(f);
      return () => listeners.delete(f);
    },
    context,
    close() {
      pause();
      stage = null;
      void ctx?.close();
      ctx = null;
    },
  };
}
export type Studio = ReturnType<typeof createStudio>;
