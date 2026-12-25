/**
 * A map of a catalogue: a round field on which every recording has its own place.
 *
 * Which way it lies from the middle says what it feels like, how far out how
 * lively it is. The feelings go round in an order in which neighbours are alike,
 * and each has room for as much music as it has. A piece with a second feeling
 * leans towards that one but stays with its first: the map never says of a piece
 * what the catalogue does not. Pieces then make room for each other, so that
 * every one can be pointed at, with a finger too.
 *
 * Pure numbers, the same for everybody: an app draws them as it likes.
 */
import type { Catalogue, Track } from "./catalogue.js";
import { drawSeed, seeded } from "./order.js";
import { orderSet } from "./playlist.js";
import { energyOf, soundDistance, waveOf } from "./sound.js";

/**
 * The ten feelings, clockwise from the top. All 362,880 orders were tried on 185
 * described recordings. What is named together for one piece should lie together:
 * the steps between such feelings add up to 328 in the best order, 492 by chance and
 * 381 in this one, which was taken because red, gold, green, blue and violet also
 * follow each other in it, as in a rainbow.
 */
export const FEELING_RING: readonly string[] = [
  "Passionate",
  "Tender",
  "Sacred",
  "Playful",
  "Serene",
  "Vast",
  "Dreamlike",
  "Psychedelic",
  "Melancholic",
  "Dark",
];

export type Place = {
  track: Track;
  /** The feeling it lies in. */
  feel: string;
  /** From the middle, to the right and down, with the edge of the field at 1. */
  x: number;
  y: number;
};
/** The part of the ring that belongs to a feeling, in turns (0 to 1) clockwise from the top. */
export type Sector = { feel: string; from: number; to: number; count: number };
export type Atlas = {
  places: readonly Place[];
  sectors: readonly Sector[];
  /** Between these two distances from the middle everything lies: the calmest inside, the liveliest outside. */
  inner: number;
  outer: number;
  at(id: string): Place | undefined;
  /** What lies nearest to a point, nearest first. */
  near(x: number, y: number, n?: number): Place[];
  /** A set from one place: the piece that was touched and then its neighbours, in an order that flows. */
  around(
    id: string,
    o?: {
      minutes?: number;
      hidden?: readonly string[];
      /** 1, 2, 3 … give other neighbours. */
      take?: number;
      cost?: (a: Track, b: Track) => number;
    },
  ): Track[];
};

const TURN = 2 * Math.PI;

/** The feeling a piece lies in: its own first one, or that of the piece it sounds most like. */
function homes(tracks: readonly Track[]): Map<Track, string> {
  const known = new Map<Track, string>();
  for (const t of tracks) {
    const own = t.vibes?.find((v) => FEELING_RING.includes(v));
    if (own) known.set(t, own);
  }
  const out = new Map(known);
  tracks.forEach((t, i) => {
    if (known.has(t)) return;
    let best = FEELING_RING[i % FEELING_RING.length] as string;
    let far = Infinity;
    for (const [other, feel] of known) {
      const d = soundDistance(t, other);
      if (d !== null && d < far) [best, far] = [feel, d];
    }
    out.set(t, best);
  });
  return out;
}

export function atlasOf(cat: Catalogue, o: { inner?: number; outer?: number } = {}): Atlas {
  const inner = o.inner ?? 0.35;
  const outer = o.outer ?? 0.9;
  const ring = FEELING_RING;
  const n = ring.length;
  // by id, so that the order of the catalogue changes nothing
  const tracks = [...cat.tracks].sort((a, b) => (a.id < b.id ? -1 : 1));
  const home = homes(tracks);
  const energy = new Map(tracks.map((t) => [t, energyOf(t)]));
  const calmFirst = (a: Track, b: Track) => (energy.get(a) as number) - (energy.get(b) as number);
  const rank = new Map([...tracks].sort(calmFirst).map((t, i) => [t, (i + 0.5) / tracks.length]));

  let turn = 0;
  const sectors: Sector[] = ring.map((feel) => {
    const count = tracks.filter((t) => home.get(t) === feel).length;
    // a third of the ring is shared evenly, so that a feeling with little music can still be read and touched
    const wide = tracks.length ? 0.35 / n + (0.65 * count) / tracks.length : 1 / n;
    const sector = { feel, from: turn, to: turn + wide, count };
    turn += wide;
    return sector;
  });

  type Dot = { track: Track; sector: number; x: number; y: number; x0: number; y0: number };
  const dots: Dot[] = [];
  sectors.forEach((s, i) => {
    const own = tracks.filter((t) => home.get(t) === s.feel).sort(calmFirst);
    own.forEach((track, k) => {
      let lean = 0;
      let weight = 0.7;
      for (const v of track.vibes ?? []) {
        const j = ring.indexOf(v);
        if (j < 0 || j === i) continue;
        let steps = (j - i + n) % n;
        if (steps > n / 2) steps -= n;
        lean += weight * Math.sign(steps) * (1 - (Math.abs(steps) - 1) / (n / 2));
        weight *= 0.4;
      }
      const across = 0.5 + 0.42 * Math.max(-1, Math.min(1, lean));
      // mostly within its own feeling, so that each fills its part from the middle to the edge
      const lively = 0.6 * ((k + 0.5) / own.length) + 0.4 * (rank.get(track) as number);
      const r = Math.sqrt(inner ** 2 + lively * (outer ** 2 - inner ** 2));
      const a = TURN * (s.from + across * (s.to - s.from));
      const [x, y] = [r * Math.sin(a), -r * Math.cos(a)];
      dots.push({ track, sector: i, x, y, x0: x, y0: y });
    });
  });

  // they push each other apart, stay in their feeling, and are drawn back to where they belong
  const gap = 0.86 * Math.sqrt((Math.PI * (outer ** 2 - inner ** 2)) / Math.max(1, dots.length));
  const pairs: [Dot, Dot][] = [];
  for (let step = 0; step < 160; step++) {
    if (step % 20 === 0) {
      // only those that could touch before the next look: all pairs, 160 times, is slow on a phone
      pairs.length = 0;
      dots.forEach((p, i) => {
        for (let j = i + 1; j < dots.length; j++) {
          const q = dots[j] as Dot;
          if (Math.hypot(p.x - q.x, p.y - q.y) < 2.5 * gap) pairs.push([p, q]);
        }
      });
    }
    for (const [p, q] of pairs) {
      const [dx, dy] = [q.x - p.x || 1e-4, q.y - p.y];
      const far = Math.hypot(dx, dy);
      if (far >= gap) continue;
      const push = (gap - far) / far / 2;
      p.x -= dx * push;
      p.y -= dy * push;
      q.x += dx * push;
      q.y += dy * push;
    }
    for (const d of dots) {
      d.x += (d.x0 - d.x) * 0.02;
      d.y += (d.y0 - d.y) * 0.02;
      const s = sectors[d.sector] as Sector;
      const r = Math.max(inner, Math.min(outer, Math.hypot(d.x, d.y)));
      const middle = (TURN * (s.from + s.to)) / 2;
      const half = (TURN * (s.to - s.from)) / 2 - (0.3 * gap) / r;
      let off = Math.atan2(d.x, -d.y) - middle;
      off -= TURN * Math.round(off / TURN);
      const a = middle + Math.max(-half, Math.min(half, off));
      d.x = r * Math.sin(a);
      d.y = -r * Math.cos(a);
    }
  }

  const places: Place[] = dots.map((d) => ({
    track: d.track,
    feel: ring[d.sector] as string,
    x: Math.round(d.x * 1e4) / 1e4,
    y: Math.round(d.y * 1e4) / 1e4,
  }));
  const byId = new Map(places.map((p) => [p.track.id, p]));
  const near = (x: number, y: number, many = 1) =>
    [...places]
      .sort((p, q) => Math.hypot(p.x - x, p.y - y) - Math.hypot(q.x - x, q.y - y))
      .slice(0, many);

  return {
    places,
    sectors,
    inner,
    outer,
    at: (id) => byId.get(id),
    near,
    around(id, opts = {}) {
      const here = byId.get(id);
      if (!here) return [];
      const seconds = (opts.minutes ?? 45) * 60;
      const dice = drawSeed(0, opts.take ?? 0);
      const others = near(here.x, here.y, places.length).filter(
        (p) => p !== here && !opts.hidden?.includes(p.track.id),
      );
      if (opts.take) {
        // another one: the same neighbourhood, a little wider, in another draw
        const place = new Map(others.map((p, i) => [p, i + 24 * seeded(dice + i * 104729)]));
        others.sort((p, q) => (place.get(p) as number) - (place.get(q) as number));
      }
      let sum = here.track.seconds;
      const chosen = others.filter((p) => {
        const room = sum < seconds;
        sum += p.track.seconds;
        return room;
      });
      return orderSet([here.track, ...chosen.map((p) => p.track)], {
        from: id,
        ...(opts.cost ? { cost: opts.cost } : {}),
      });
    },
  };
}

/**
 * Where to listen in, in seconds: the first place at which a recording is nearly
 * as full as it ever gets. A few seconds from there say more than its beginning.
 */
export function listenInAt(t: Track): number {
  const s = t.sound;
  const wave = s ? waveOf(s) : [];
  const top = Math.max(0, ...wave);
  if (!s || !top) return Math.round(t.seconds * 0.3);
  const full = wave.findIndex((v, i) => (i / wave.length) * t.seconds >= s.from && v >= 0.85 * top);
  const at = full < 0 ? 0.3 * t.seconds : (full / wave.length) * t.seconds - 1;
  return Math.max(0, Math.min(Math.round(at), t.seconds - 20));
}
