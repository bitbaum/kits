/**
 * In what groups do beats go: in twos and fours, or in threes?
 *
 * A piece is most like itself where its figures come round again. So what begins
 * in every half beat is laid beside what begins so many half beats later. Where
 * a figure takes one and a half of the beats that were followed, the ear has
 * counted every second note of triplets: under the first movement of the
 * "Moonlight" it hears 81 beats a minute where a pianist counts 54. Where it
 * takes three beats, the bar has three.
 *
 * On 84 recordings of people whose scores or manner are known, `triplets` was
 * 0.09 to 0.14 for the three that go in them and at most 0.03 for the others;
 * `threes` was above 0.05 for seven pieces in three and for none in four.
 */
import { beatAt, evened, secondsAt, type Grid } from "./grid.js";

/** The parts of the spectrum that are looked at, from a deep bass to where a melody ends. */
export const BANDS = 48;
const LOW = 60;
const HIGH = 3000;
/** Which of them a frequency lies in, or -1. */
export const bandOf = (hz: number): number =>
  hz < LOW || hz > HIGH
    ? -1
    : Math.min(BANDS - 1, Math.floor((BANDS * Math.log2(hz / LOW)) / Math.log2(HIGH / LOW)));

/** From here on the beats are to be counted one and a half times as slowly. */
export const TRIPLETS = 0.08;
/** From here on there are three beats to a bar. */
export const THREES = 0.05;

/**
 * `rises`: how much begins in each band, frame after frame, `BANDS` numbers a
 * frame; `frameAt`: the frame a second of the recording belongs to.
 */
export function groupsOf(
  g: Grid,
  rises: Float32Array,
  frameAt: (seconds: number) => number,
): { triplets: number; threes: number } {
  const grid = evened(g);
  const frames = rises.length / BANDS;
  const slots: Float32Array[] = [];
  const first = beatAt(grid, grid.beats[0] ?? 0);
  for (let i = 0; i < 2 * (g.beats.length - 1); i++) {
    const t = secondsAt(grid, first + i / 2);
    const next = secondsAt(grid, first + (i + 1) / 2);
    const slot = new Float32Array(BANDS);
    const to = Math.min(frames, frameAt((t + next) / 2));
    for (let f = Math.max(0, Math.ceil(frameAt(t - (next - t) / 2))); f < to; f++)
      for (let b = 0; b < BANDS; b++)
        slot[b] = (slot[b] as number) + (rises[f * BANDS + b] as number);
    slots.push(slot);
  }
  if (slots.length < 48) return { triplets: 0, threes: 0 };
  // what begins everywhere says nothing about where one is
  for (let b = 0; b < BANDS; b++) {
    const usual = slots.reduce((s, x) => s + (x[b] as number), 0) / slots.length;
    for (const x of slots) x[b] = (x[b] as number) - usual;
  }
  const size = slots.map((x) => Math.sqrt(x.reduce((s, v) => s + v * v, 1e-9)));
  const like = (lag: number) => {
    let same = 0;
    let all = 0;
    for (let i = 0; i + lag < slots.length; i++) {
      const x = slots[i] as Float32Array;
      const y = slots[i + lag] as Float32Array;
      for (let b = 0; b < BANDS; b++) same += (x[b] as number) * (y[b] as number);
      all += (size[i] as number) * (size[i + lag] as number);
    }
    return same / (all || 1);
  };
  const mean = (...lags: number[]) => lags.reduce((s, l) => s + like(l), 0) / lags.length;
  return {
    triplets: mean(3, 9) - mean(2, 4, 8, 10),
    threes: mean(6, 12, 18) - mean(4, 8, 10, 16),
  };
}
