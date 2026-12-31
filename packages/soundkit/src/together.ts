/**
 * Listening together: what a room of listeners agrees on, and where its music
 * is at any moment.
 *
 * Nothing here knows a network. A room is five values that anybody may hold,
 * and every listener works out the same place in the music from them and from
 * one clock they share. So nobody has to tell the others that a piece has
 * ended: each of them knows.
 */

/** What a room agrees on. */
export type Room = {
  /** The pieces, in order. */
  ids: string[];
  /** Which of them played at `since`. */
  at: number;
  /** The second of that piece at `since`. */
  from: number;
  /** When that was, in milliseconds of the clock all listeners share. */
  since: number;
  playing: boolean;
};

/** Where a room is in its music. `over`: its last piece has ended. */
export type Whereabouts = {
  at: number;
  id: string;
  position: number;
  playing: boolean;
  over: boolean;
  /** Seconds until this piece ends. */
  left: number;
  /** The piece before this one and the piece after it, where there is one. */
  before: string | null;
  next: string | null;
  /** How long the piece before is, in seconds; 0 where there is none. */
  beforeSeconds: number;
};

/** What one listener hears. */
export type Listening = { id: string; position: number; playing: boolean };

/** What a listener has to do to be where the room is. */
export type CatchUp = { pick?: string; seek?: number; play?: boolean };

/** No room holds more pieces than this. */
export const ROOM_PIECES = 300;
const NAME = /^[a-z0-9][a-z0-9-]{0,79}$/;
/** No piece is longer than this, in seconds. */
const LONGEST = 6 * 60 * 60;
/**
 * Where one piece ends and the next begins, listeners are this many seconds
 * apart without being apart: a recording is seldom as long to the second as its
 * catalogue says, so one player goes on a moment before another.
 */
const SEAM = 2.5;

/**
 * Where the room is at `now`, a time of the shared clock. `seconds` is how long
 * a piece is: one that a listener does not have (0) takes no time, and is passed
 * over. Null for a room without pieces.
 */
export function whereabouts(
  room: Room,
  seconds: (id: string) => number,
  now: number,
): Whereabouts | null {
  const { ids } = room;
  if (!ids.length) return null;
  const long = (i: number) => {
    const s = seconds(ids[i]!);
    return Number.isFinite(s) && s > 0 ? s : 0;
  };
  let at = Math.min(ids.length - 1, Math.max(0, Math.floor(room.at) || 0));
  const from = Math.max(0, room.from || 0);
  const there = (position: number, playing: boolean, over = false): Whereabouts => ({
    at,
    id: ids[at]!,
    position,
    playing,
    over,
    left: Math.max(0, long(at) - position),
    before: ids[at - 1] ?? null,
    next: ids[at + 1] ?? null,
    beforeSeconds: at > 0 ? long(at - 1) : 0,
  });
  if (!room.playing) return there(Math.min(from, long(at) || from), false);
  let position = from + Math.max(0, now - room.since) / 1000;
  while (position >= long(at)) {
    if (at === ids.length - 1) return there(long(at), false, true);
    position -= long(at);
    at++;
  }
  return there(position, true);
}

/**
 * What a listener has to do to be where the room is, or null when they are
 * there. `within`: so many seconds apart nobody hears as apart, and a jump to
 * close them would be heard.
 */
export function catchUp(where: Whereabouts, mine: Listening, within = 0.6): CatchUp | null {
  if (mine.id !== where.id) {
    // At the seam between two pieces, one player is a moment ahead of another: both are there.
    // Only at the seam: whoever is in the middle of the piece before has not heard that somebody skipped it.
    const ahead = mine.id === where.next && where.left < SEAM && mine.position < 2 * SEAM;
    const behind =
      mine.id === where.before &&
      where.position < SEAM &&
      mine.position > where.beforeSeconds - 2 * SEAM;
    if (where.playing && mine.playing && (ahead || behind)) return null;
    return { pick: where.id, seek: where.position, play: where.playing };
  }
  const todo: CatchUp = {};
  // standing still, both must show the same place; while it runs, a little apart is as good as there
  if (Math.abs(mine.position - where.position) > (where.playing ? within : 0.05))
    todo.seek = where.position;
  if (mine.playing !== where.playing) todo.play = where.playing;
  return todo.seek === undefined && todo.play === undefined ? null : todo;
}

/**
 * The room after one listener did something: what they hear now is what the
 * room agrees on from `now`. A piece that was not in the room is put in after
 * the one that played (`was`), as somebody puts a record on.
 */
export function roomOf(ids: readonly string[], mine: Listening, now: number, was = -1): Room {
  const list = [...ids];
  let at = list.indexOf(mine.id);
  if (at < 0) {
    at = Math.min(list.length, Math.max(0, was + 1));
    list.splice(at, 0, mine.id);
  }
  return {
    ids: list,
    at,
    from: Math.max(0, mine.position || 0),
    since: now,
    playing: mine.playing,
  };
}

/**
 * How far a listener's clock is from the shared one, in milliseconds to add to
 * their own: they asked at `sent`, were told `theirs`, and heard it at
 * `received`. Half the way there and back is taken for the way back.
 */
export const clockApart = (sent: number, theirs: number, received: number): number =>
  theirs - (sent + received) / 2;

/**
 * What somebody sent as a room, as a room, or null where it is none: for the
 * one who keeps rooms, who must not trust what arrives. `since` is not theirs
 * to say: the keeper of the clock sets it.
 */
export function cleanRoom(value: unknown): Omit<Room, "since"> | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Record<string, unknown>;
  const { ids, at, from, playing } = v;
  if (!Array.isArray(ids) || !ids.length || ids.length > ROOM_PIECES) return null;
  if (!ids.every((id): id is string => typeof id === "string" && NAME.test(id))) return null;
  if (typeof at !== "number" || !Number.isInteger(at) || at < 0 || at >= ids.length) return null;
  if (typeof from !== "number" || !Number.isFinite(from) || from < 0 || from > LONGEST) return null;
  if (typeof playing !== "boolean") return null;
  return { ids: [...ids], at, from, playing };
}
