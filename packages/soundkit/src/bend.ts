/**
 * One point that bends a whole track, for a hand that does not know what a
 * filter is: left is dark and right is bright, up is a dream (rooms, repeats,
 * wide) and down is dirt (tape, distortion, worn-out drums). The middle is the
 * track as it was made, so nothing is lost by playing with it.
 *
 * It lies on top of the knobs and changes none of them. `Project.bend` keeps the
 * point; the stage asks here what it means.
 */
import type { Fx, Project, Role } from "./project.js";

export type Bend = { x: number; y: number };

const held = (v: number) => (Number.isFinite(v) ? Math.min(1, Math.max(-1, v)) : 0);
const upTo1 = (v: number, by: number) => v + (1 - v) * by;

/** A track with the point somewhere else. Near the middle it is the middle: a hand that lets go there meant it. */
export function bent(p: Project, at: Bend): Project {
  const [x, y] = [held(at.x), held(at.y)];
  const { bend: _was, ...rest } = p;
  void _was;
  return Math.hypot(x, y) < 0.04 ? rest : { ...rest, bend: { x, y } };
}
export const bendOf = (p: Pick<Project, "bend">): Bend => p.bend ?? { x: 0, y: 0 };

/**
 * What the point does to the whole. `drive` is what goes into the curve,
 * `shelf` in dB, `thin` in Hz. `level` keeps it as loud as before, because
 * louder always sounds better and hides what was done: rooms add sound to the
 * sound (measured over seven styles, 1.5 to 5 dB at the top), and what is torn
 * comes out quieter.
 */
export function bentMaster(p: Pick<Project, "bend" | "master">) {
  const { x, y } = bendOf(p);
  const m = p.master;
  const [up, down] = [Math.max(0, y), Math.max(0, -y)];
  const tone = m.tone + 0.8 * Math.min(0, x);
  return {
    drive: Math.min(0.95, m.drive * 0.45 + down * 0.5),
    tone: Math.max(-1, Math.min(0, tone)),
    shelf: Math.max(0, 7.5 + tone * 24 + 7 * Math.max(0, x)),
    thin: 26 * Math.pow(8, Math.max(0, x)),
    wow: Math.min(1, m.wow + down * 0.2 + up * 0.12),
    space: upTo1(m.space, up * 0.8),
    echo: upTo1(m.echo, up * 0.6),
    level: Math.pow(10, (2 * down - 2.8 * up) / 20),
  };
}

/** What it adds to the knobs of one part. A dream leaves drums and bass where they stand, or there is no floor. */
export function bentKnobs(bend: Bend | undefined, role: Role): Partial<Fx> {
  if (!bend || role === "noise") return {};
  const [up, down] = [Math.max(0, bend.y), Math.max(0, -bend.y)];
  if (role === "bass") return { drive: 0.35 * down, space: 0.05 * up };
  if (role === "drums") return { drive: 0.3 * down, crush: 0.25 * down, space: 0.15 * up };
  return {
    drive: 0.25 * down,
    crush: 0.3 * down,
    space: 0.5 * up,
    echo: 0.3 * up,
    chorus: 0.35 * up,
  };
}
