/**
 * Does the sound come out whole? A browser counts for itself how long it had
 * nothing to give its loudspeaker (`AudioContext.playbackStats`): that is what
 * somebody hears as music that stops and starts. A page asks every second or
 * so and acts on it, since nobody can mix on sound that breaks.
 *
 * Why it breaks: the thread that makes the sound has to be done with every
 * 128 samples within three thousandths of a second. Speed and pitch apart from
 * each other (`stretch`) is by far the most that is asked of it, so that is
 * what a page gives up first: a record then runs as a real one does, a little
 * higher when it is faster.
 */

/** What was counted up to a moment: seconds of sound, seconds of it that were missing, and how often it broke. */
export type SoundCount = { played: number; lost: number; breaks: number };

/** What a browser has counted, or null where it does not count. */
export function soundCount(context: unknown): SoundCount | null {
  const s = (context as { playbackStats?: Record<string, unknown> } | null)?.playbackStats;
  if (!s) return null;
  const n = (...names: string[]) => {
    for (const k of names) if (typeof s[k] === "number") return s[k] as number;
    return null;
  };
  const played = n("totalFramesDuration", "totalDuration");
  const lost = n("fallbackFramesDuration", "underrunDuration");
  const breaks = n("fallbackFramesEvents", "underrunEvents");
  return played === null || lost === null ? null : { played, lost, breaks: breaks ?? 0 };
}

/** So long has to be looked at before anything is said (seconds of sound). */
export const STEADY_LOOK = 2.5;
/** More than this much of the sound missing is heard as breaking: two in a hundred. */
export const STEADY_MOST = 0.02;

/**
 * Between two counts: is the sound breaking? Null while too little was heard to
 * say. One break when something starts is nothing; a few in a hundred of the
 * sound gone is what nobody can listen to.
 */
export function soundBreaks(before: SoundCount, now: SoundCount): boolean | null {
  const played = now.played - before.played;
  if (played < STEADY_LOOK) return null;
  const lost = now.lost - before.lost;
  return lost / played > STEADY_MOST && now.breaks - before.breaks >= 3;
}
