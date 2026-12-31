/**
 * A player controller around one HTMLAudioElement, with no markup.
 *
 * It owns what every page player re-implemented: a fade in and out instead of
 * a click, the queue (see queue.ts), the listener's narrowing and verdicts,
 * the position kept across page loads, the next piece when one ends. The app
 * owns everything a person sees — buttons, words, layout — and repaints from
 * `subscribe`.
 *
 * Framework-free and DOM-optional: give it anything shaped like an audio
 * element and like Web Storage, so it runs in a test as it runs on a page.
 */
import type { Catalogue, Track } from "./catalogue.js";
import { cleanSelection, allowedBy, selectTracks, type Selection } from "./filters.js";
import { dayNumber } from "./order.js";
import * as Q from "./queue.js";
import { steadyFrame } from "./frame.js";

export type AudioLike = {
  src: string;
  currentTime: number;
  readonly duration: number;
  readonly paused: boolean;
  readonly readyState: number;
  volume: number;
  preload?: string;
  play(): Promise<void> | void;
  pause(): void;
  addEventListener(type: string, fn: () => void, options?: { once?: boolean }): void;
};

export type StorageLike = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
};

export type PlayerOptions = {
  catalogue: Catalogue;
  audio: AudioLike;
  /** The URL of a track's file. */
  src: (t: Track) => string;
  /** Per-visit memory: the piece, the second reached, whether it was playing. `sessionStorage` on a page. */
  session?: StorageLike | null;
  /** Per-listener memory: the narrowing, hidden and liked pieces. `localStorage` on a page. */
  local?: StorageLike | null;
  /** Storage key prefix. Default "soundkit". */
  key?: string;
  /** The listener's clock (for the seed of the day). Default `new Date()`. */
  now?: () => Date;
  /** Relative odds for a track at this moment (the hour, the weather, the page). Default 1. */
  weight?: (t: Track) => number;
  /** Words for why a piece was drawn. */
  reason?: (t: Track) => string;
  /** The order a listener sees, for "next" after a hand-picked piece. Default the catalogue's. */
  order?: () => readonly string[];
  /** Fade length in ms. Default 1200. */
  fadeMs?: number;
  /** Volume after the fade in. Default 0.7. */
  volume?: number;
  /** Animation frame scheduler. Default `steadyFrame`, which also runs in a hidden tab. */
  frame?: (cb: (now: number) => void) => unknown;
  /** Milliseconds clock for fades. Default performance.now(). */
  clock?: () => number;
};

export type PlayerEvent =
  | "change" // anything a person would see changed: the piece, playing or not, the narrowing, the verdicts
  | "time" // the position moved
  | "loading" // waiting for data
  | "ready" // data arrived
  | "error"; // the file could not be played

export type Player = {
  track(): Track;
  queue(): Q.QueueState;
  selection(): Selection;
  /** The tracks the narrowing lets through (all, when it lets none). */
  pool(): Track[];
  /** From the press on: a pause counts at once, while the sound still fades. */
  playing(): boolean;
  /** Told to play, and nothing is heard yet: the file is still on its way. */
  waiting(): boolean;
  /** The file did not come, or could not be played. `play()` asks for it again. */
  failed(): boolean;
  /** Has the listener pressed play at least once this visit? */
  started(): boolean;
  /** Was it playing when the page was left? (A hard load in the middle of a piece may call `play()`.) */
  wasPlaying(): boolean;
  position(): number;
  duration(): number;
  /**
   * Draw the piece the first press will play, so that a button can name it. Nothing is
   * loaded and nothing is kept; without it the draw is made by `play()`.
   */
  cue(): void;
  play(): Promise<void>;
  /** With `ms` the sound goes out over that long: somebody falls asleep. `play()` meanwhile takes it back. */
  pause(ms?: number): void;
  toggle(): void;
  /** The piece that plays is the last one: at its end it is quiet. Another piece takes this back. */
  stopAfter(on: boolean): void;
  stopsAfter(): boolean;
  next(keepPlaying?: boolean): void;
  /** Back to the start of the piece, or, in its first seconds, to the piece before. */
  previous(): void;
  /**
   * Play these in this order (a playlist, a set), then go on by chance as
   * before. An empty list ends it. The set outlives a page load; picking a
   * piece that is not in it, narrowing, or `surprise` ends it.
   */
  setList(ids: readonly string[], play?: boolean): void;
  /** The set being played, in order; empty when there is none. */
  list(): string[];
  pick(id: string): void;
  /**
   * Pieces that are not of the catalogue: somebody's own files. They can be picked, liked, and
   * stand in a set or in `order`; by chance they never come. Each call gives all of them, and
   * may come late, when they were looked up: a visit that was left in one goes on with it.
   */
  also(tracks: readonly Track[]): void;
  surprise(): void;
  setSelection(sel: Selection): void;
  seek(seconds: number): void;
  /** How loud it is while it plays, 0 to 1. */
  volume(): number;
  /** For this visit. An iPhone leaves it as it is: there only its own buttons change it. */
  setVolume(v: number): void;
  hide(id?: string): void;
  unhide(id: string): void;
  like(id?: string): void;
  subscribe(fn: (e: PlayerEvent) => void): () => void;
  save(): void;
};

type Saved = {
  current?: string;
  t?: number;
  started?: boolean;
  playing?: boolean;
  list?: string[];
} & Partial<Q.QueueState>;

function read<T>(s: StorageLike | null | undefined, key: string): T | null {
  try {
    const raw = s?.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}
function write(s: StorageLike | null | undefined, key: string, v: unknown): void {
  try {
    s?.setItem(key, JSON.stringify(v));
  } catch {
    /* storage full or off: the visit goes on without memory */
  }
}

export function createPlayer(o: PlayerOptions): Player {
  const cat = o.catalogue;
  const { audio } = o;
  const key = o.key ?? "soundkit";
  const fadeMs = o.fadeMs ?? 1200;
  let level = o.volume ?? 0.7;
  const now = o.now ?? (() => new Date());
  const clock = o.clock ?? (() => performance.now());
  const frame = o.frame ?? steadyFrame(clock);
  if (!cat.tracks.length) throw new Error("soundkit: a player needs at least one track");

  const listeners = new Set<(e: PlayerEvent) => void>();
  const emit = (e: PlayerEvent) => listeners.forEach((fn) => fn(e));

  const visit = read<Saved>(o.session, `${key}:visit`);
  const prefs = read<{ selection?: Selection; hidden?: string[]; liked?: string[] }>(
    o.local,
    `${key}:prefs`,
  );
  const byId = new Map(cat.tracks.map((t) => [t.id, t]));
  const unknown = (ids?: readonly string[]) => (ids ?? []).filter((id) => !byId.has(id));
  let q = Q.initialQueue(cat.tracks, {
    ...(visit ?? {}),
    hidden: prefs?.hidden,
    liked: prefs?.liked,
  });
  let sel = cleanSelection(cat, prefs?.selection);
  let resumeAt = q.fresh ? 0 : Math.max(0, visit?.t ?? 0);
  /** It may name pieces that nobody knows (yet). */
  let list = Array.isArray(visit?.list) ? visit.list.slice() : [];
  const trail: string[] = []; // what was on before, for `previous`
  let started = !q.fresh && !!visit?.started;
  let was = !q.fresh && !!visit?.playing;
  /** The visit before, where its piece is none of the catalogue: `also` may bring it. */
  let left = q.fresh && visit?.current ? visit : null;
  /** What was said of pieces that nobody knows (yet). */
  let waits = { hidden: unknown(prefs?.hidden), liked: unknown(prefs?.liked) };
  let guests = new Set<string>();
  let fadeId = 0;
  let leaving = false; // paused, and fading out
  let late = false; // playing, and waiting for data
  let broken = false; // the file did not come
  let own = false; // the piece on now came by itself, not by hand
  let last = false; // nothing follows the piece on now
  let missed = 0; // how many in a row did not come
  let loadId = 0;
  audio.preload = "none";

  const track = () => byId.get(q.current) ?? (cat.tracks[0] as Track);
  const allow = () => {
    const of = allowedBy(cat, sel);
    return (t: Track) => guests.has(t.id) || of(t);
  };
  const opts = (): Q.DrawOptions & { order?: readonly string[] } => ({
    day: dayNumber(now()),
    allow: allow(),
    weight: o.weight,
    reason: o.reason,
    order: o.order ? o.order() : cat.tracks.map((t) => t.id),
  });
  const ready = () => !!audio.src && audio.readyState > 0;
  const playing = () => !audio.paused && !leaving && !broken;
  const position = () => (ready() ? audio.currentTime : resumeAt);
  const duration = () =>
    Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : track().seconds;

  function save() {
    write(o.session, `${key}:visit`, {
      current: q.current,
      t: position(),
      started,
      playing: playing(),
      manual: q.manual,
      step: q.step,
      played: q.played,
      why: q.why,
      list,
    });
    const all = (k: "hidden" | "liked") => [...q[k], ...waits[k]];
    write(o.local, `${key}:prefs`, { selection: sel, hidden: all("hidden"), liked: all("liked") });
  }

  function fade(to: number, done?: () => void, ms = fadeMs) {
    const id = ++fadeId;
    const from = audio.volume;
    const t0 = clock();
    const tick = (n: number) => {
      if (id !== fadeId) return; // a newer fade took over
      const k = ms > 0 ? Math.min(1, (n - t0) / ms) : 1;
      audio.volume = Math.min(1, Math.max(0, from + (to - from) * k));
      if (k < 1) frame(tick);
      else done?.();
    };
    frame(tick);
  }

  function load() {
    fadeId++; // the piece before may still be fading out: that must not stop this one
    leaving = late = broken = own = last = false;
    loadId++;
    left = null;
    resumeAt = 0;
    audio.src = o.src(track());
  }

  /** Nothing to hear, and it says so once: the element and `play()` both tell of one failure. */
  function fail() {
    if (broken) return;
    late = false;
    fadeId++;
    // one that came by itself is passed over, so a set does not end at a hole in it
    if (own && missed < (list.length || 3)) {
      missed++;
      return follow();
    }
    broken = true;
    audio.pause();
    emit("error");
    emit("change");
  }

  /** The first piece of a visit, unless there is one. */
  const begin = () => {
    if (q.fresh) q = Q.begin(q, cat.tracks, opts());
  };

  function play(): Promise<void> {
    begin();
    left = null;
    if (leaving && !audio.paused) {
      // taken back while it fades: it swells again from where it is
      leaving = false;
      fade(level);
      emit("change");
      save();
      return Promise.resolve();
    }
    if (!audio.src || broken) {
      if (broken) resumeAt = position();
      broken = false;
      audio.src = o.src(track()); // where it is to begin (`resumeAt`) is set when the file is there
    }
    started = true;
    fadeId++;
    audio.volume = 0;
    const mine = loadId;
    return Promise.resolve(audio.play())
      .then(() => {
        if (mine === loadId && !leaving) fade(level);
      })
      .catch((e: unknown) => {
        // broken off by the next piece or by a pause, or a browser that wants a press first: the file is fine
        const name = (e as { name?: string } | null)?.name;
        if (mine === loadId && name !== "AbortError" && name !== "NotAllowedError") fail();
      })
      .finally(() => {
        emit("change");
        save();
      });
  }

  function pause(ms = fadeMs) {
    if (audio.paused) return;
    leaving = true;
    fade(
      0,
      () => {
        leaving = false;
        audio.pause();
      },
      ms,
    );
    emit("change");
    save();
  }

  /** The next of the set that has not been sent away, or null at its end. */
  function nextOfList(): string | null {
    const at = list.indexOf(q.current);
    return list.slice(at + 1).find((id) => byId.has(id) && !q.hidden.includes(id)) ?? null;
  }

  function next(keepPlaying = playing()) {
    trail.push(q.current);
    const id = list.length ? nextOfList() : null;
    if (id) q = Q.pick(q, id);
    else if (list.length) {
      list = [];
      q = Q.surprise(q);
    }
    if (!id) {
      const o = opts();
      // one of somebody's own that stands in no order: by chance again
      if (guests.has(q.current) && !o.order?.includes(q.current)) q = Q.surprise(q);
      q = Q.next({ ...q, fresh: false }, q.manual ? [...byId.values()] : cat.tracks, o);
    }
    load();
    if (keepPlaying) void play();
    else {
      if (!audio.paused) audio.pause();
      emit("change");
    }
    save();
  }

  /** On to the next without anybody asking. */
  function follow() {
    next(true);
    own = true;
  }

  function pick(id: string) {
    if (!byId.has(id)) return;
    if (id !== q.current) trail.push(q.current);
    if (!list.includes(id)) list = [];
    q = Q.pick(q, id);
    load();
    void play();
    save();
  }

  const api: Player = {
    track,
    queue: () => q,
    selection: () => sel,
    pool: () => {
      const s = selectTracks(cat, sel);
      return s.length ? s : cat.tracks.slice();
    },
    playing,
    waiting: () => late && playing(),
    failed: () => broken,
    started: () => started,
    wasPlaying: () => was,
    position,
    duration,
    cue() {
      if (!q.fresh) return;
      begin();
      emit("change");
    },
    play,
    pause,
    toggle: () => (playing() ? pause() : void play()),
    stopAfter(on) {
      last = on;
      emit("change");
    },
    stopsAfter: () => last,
    next,
    previous() {
      let before = position() > 4 ? undefined : trail.pop();
      while (before && !byId.has(before)) before = trail.pop();
      if (!before) return api.seek(0);
      q = Q.pick(q, before);
      const on = playing();
      load();
      if (on) void play();
      else emit("change");
      save();
    },
    pick,
    also(tracks) {
      for (const id of guests) byId.delete(id);
      const all = tracks.filter((t) => !byId.has(t.id));
      guests = new Set(all.map((t) => t.id));
      for (const t of all) byId.set(t.id, t);
      const known = (k: "hidden" | "liked") => [
        ...q[k].filter((id) => byId.has(id)),
        ...waits[k].filter((id) => guests.has(id)),
      ];
      q = { ...q, hidden: known("hidden"), liked: known("liked") };
      waits = { hidden: unknown(waits.hidden), liked: unknown(waits.liked) };
      if (left?.current && guests.has(left.current)) {
        q = Q.initialQueue([...byId.values()], { ...left, hidden: q.hidden, liked: q.liked });
        resumeAt = Math.max(0, left.t ?? 0);
        started = !!left.started;
        was = !!left.playing;
        left = null;
      }
      // the piece on now was taken away
      if (!byId.has(q.current)) return next(playing());
      emit("change");
    },
    list: () => list.filter((id) => byId.has(id)),
    setList(ids, start = true) {
      list = [...new Set(ids)].filter((id) => byId.has(id));
      const first = list.find((id) => !q.hidden.includes(id));
      if (first && start) {
        if (first !== q.current) return pick(first);
        q = Q.pick(q, first);
        if (!playing()) void play();
      }
      emit("change");
      save();
    },
    surprise() {
      list = [];
      q = Q.surprise(q);
      if (playing()) next(true);
      else {
        emit("change");
        save();
      }
    },
    setSelection(s) {
      sel = cleanSelection(cat, s);
      list = [];
      q = Q.surprise(q);
      // the piece on now stays if it belongs; otherwise the next is drawn from the new set
      if (!allow()(track())) {
        if (!playing()) {
          q = Q.draw({ ...q, fresh: false }, cat.tracks, opts());
          load();
        } else return next(true);
      }
      emit("change");
      save();
    },
    seek(s) {
      const to = Math.max(0, Math.min(duration() - 0.5, s));
      if (ready()) audio.currentTime = to;
      else resumeAt = to;
      emit("time");
      save();
    },
    volume: () => level,
    setVolume(v) {
      level = Math.min(1, Math.max(0, v));
      if (playing() && !audio.paused) fade(level, undefined, Math.min(fadeMs, 250));
      emit("change");
    },
    hide(id = q.current) {
      q = Q.hide(q, id);
      if (id === q.current) return next(playing());
      emit("change");
      save();
    },
    unhide(id) {
      q = Q.unhide(q, id);
      emit("change");
      save();
    },
    like(id = q.current) {
      q = Q.like(q, id);
      emit("change");
      save();
    },
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    save,
  };

  let lastSave = 0;
  audio.addEventListener("play", () => {
    emit("change");
    save();
  });
  audio.addEventListener("pause", () => {
    emit("change");
    save();
  });
  audio.addEventListener("ended", () => (last ? next(false) : follow()));
  audio.addEventListener("waiting", () => {
    late = true;
    emit("loading");
  });
  audio.addEventListener("playing", () => {
    late = false;
    missed = 0;
    emit("ready");
  });
  audio.addEventListener("error", fail);
  audio.addEventListener("loadedmetadata", () => {
    // A place asked for before the file was there: a visit that is resumed, a
    // broken file asked for again, or a jump right after the piece was chosen.
    if (resumeAt > 0) {
      audio.currentTime = Math.min(resumeAt, Math.max(0, duration() - 0.5));
      resumeAt = 0;
    }
    emit("time");
  });
  audio.addEventListener("timeupdate", () => {
    late = false;
    emit("time");
    const t = clock();
    if (t - lastSave > 4000) {
      lastSave = t;
      save();
    }
  });
  return api;
}
