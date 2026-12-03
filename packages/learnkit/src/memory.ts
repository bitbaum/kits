/**
 * When each question comes back — so what was learned is asked again just
 * before it would be forgotten, instead of never or at random.
 *
 * THE GAP IT CLOSES. The learner model (`model.ts`) knows which AREAS are weak,
 * and `history.ts` knows what was asked lately; neither knows TIME. This is
 * where each question's next day is kept.
 *
 * BY MEMORY, NOT BY CALENDAR (practice plan step 4, 2026-12-01). Until then
 * every question walked the same ladder as kept words — 1, 3, 7, 16, 35 days
 * (1, 3, 7, 16, 35 days), back to day 1 on a miss — whatever the question. Measured
 * with a simulated learner (80% right, up to three sittings a day, the whole
 * course; `schedule.test.ts`): the due pile grew by about 80 questions a week
 * and stood at 917 after twelve weeks.
 *
 * Now each question carries a memory state — STABILITY (days until the chance
 * of recalling it falls to 90%) and DIFFICULTY (1 to 10) — and its next day
 * follows from them: FSRS, the open Free Spaced Repetition Scheduler (Ye, Su
 * and Cao 2022, https://doi.org/10.1145/3534678.3539081), version 5, with its
 * published default weights. The formulas and the weights are those of
 * ts-fsrs 6.0.1 (MIT), `src/models/fsrs-5/algorithm.ts` and `constants.ts`,
 * read from the npm package; written out here rather than installed because
 * that package needs Node 24. Same-day learning steps (FSRS's "short term")
 * are left out: a sitting counts only the first answer to a question, so
 * there are none to schedule.
 *
 * A QUESTION HAS THREE STATES, and the order a sitting takes them in is the
 * point of the module (`urgency`):
 *
 *   due      its day has come — asked first, most overdue first;
 *   new      never answered — fills what is left;
 *   resting  answered, and not due yet — asked only when nothing else is
 *            left, soonest first. Asking it early spends the spacing that
 *            makes the next answer worth more.
 *
 * A DAY HAS A CAP (`REVIEWS_PER_DAY`): what a learner is told today asks is
 * at most that many, less the reviews already answered today (`todayCount`);
 * and a sitting takes fewer new questions while the pile is large
 * (`newShareFor`), because every new question is a future review.
 *
 * ONLY THE FIRST ANSWER IN A SITTING COUNTS, as for the model and for kept
 * words: a question requeued after a miss is answered a minute after seeing
 * the answer, which is not the retrieval the schedule is built on. The caller
 * enforces that; this module records what it is handed.
 *
 * Kept words (`recall:` items) are not recorded here: they carry their own
 * schedule on the word, and two schedules for one word would disagree.
 *
 * WHERE IT LIVES: the browser, like the model, and synced to the account only
 * when the learner turns sync on. Pure: every function returns a new value.
 */

/** One question's place in the schedule. Times are epoch milliseconds. */
export type Card = {
  /**
   * Right answers in a row, at most `MAX_STEP`. Kept from the
   * old ladder so a card written by either version reads in both; nothing
   * schedules by it any more.
   */
  step: number;
  /** When it is due again. */
  due: number;
  /** When it was last answered — the newer answer wins across devices. */
  seen: number;
  /** How often it was answered wrong after having been answered at all. */
  lapses: number;
  /**
   * FSRS stability in days. Absent on a card written before 2026-12-01: it
   * is then read from the interval that card was given (`stateOf`).
   */
  s?: number;
  /** FSRS difficulty, 1 to 10. Absent on an older card, like `s`. */
  d?: number;
  /** How many answers have been scheduled on it. Absent on an older card. */
  n?: number;
};

/** Cards by item id. */
export type Memory = Readonly<Record<string, Card>>;

export const NO_MEMORY: Memory = {};

const DAY_MS = 86_400_000;

/** The highest `step` a card counts to: kept only so cards written before FSRS still read. */
export const MAX_STEP = 5;

/**
 * The most cards a stored memory may hold. Every question in the packs is
 * about 1,800; this leaves room to grow and bounds what a hostile or broken
 * record can make a page parse.
 */
export const MEMORY_LIMIT = 10_000;

/** Whether an item is scheduled here at all. */

/** FSRS-5 default weights (ts-fsrs 6.0.1, `FSRS5_DEFAULT_WEIGHTS`). */
export const FSRS_WEIGHTS = [
  0.40255, 1.18385, 3.173, 15.69105, 7.1949, 0.5345, 1.4604, 0.0046, 1.54575, 0.1192, 1.01925,
  1.9395, 0.11, 0.29605, 2.2698, 0.2315, 2.9898, 0.51655, 0.6621,
] as const;
const DECAY = 0.5;
const FACTOR = 19 / 81;
const S_MIN = 0.01;
const S_MAX = 36_500;

/**
 * The chance of recall the schedule aims at when a question comes back: 90%,
 * FSRS's own default. With FSRS-5's curve this makes the interval equal to
 * the stability, in days.
 */
export const DESIRED_RETENTION = 0.9;

/**
 * The longest a question waits: half a year. OURS, not a finding — a course
 * is not a lifetime deck, and a question that never comes back has quietly
 * left the course. FSRS itself allows a century.
 */
export const MAX_INTERVAL_DAYS = 180;

/**
 * How many reviews a day is told it has, at most: three sittings of eight.
 * OURS, not a finding: a ceiling, and most days are under it.
 */
export const REVIEWS_PER_DAY = 24;

/** FSRS ratings used here: a miss (Again), a right answer chosen (Good), typed (Easy). */
export type Rating = 1 | 3 | 4;

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const w = FSRS_WEIGHTS;

/** The chance of recalling a question `days` after it was last answered. */
export function retrievability(days: number, stability: number): number {
  return Math.pow(1 + (FACTOR * Math.max(0, days)) / stability, -DECAY);
}

const initialDifficulty = (g: Rating) => clamp(w[4] - Math.exp((g - 1) * w[5]) + 1, 1, 10);

function nextDifficulty(d: number, g: Rating): number {
  const delta = -w[6] * (g - 3);
  const damped = d + (delta * (10 - d)) / 9;
  return clamp(w[7] * initialDifficulty(4) + (1 - w[7]) * damped, 1, 10);
}

function nextStability(d: number, s: number, r: number, g: Rating): number {
  if (g === 1) {
    const afterFail =
      w[11] * Math.pow(d, -w[12]) * (Math.pow(s + 1, w[13]) - 1) * Math.exp((1 - r) * w[14]);
    return clamp(Math.min(s, afterFail), S_MIN, S_MAX);
  }
  const easy = g === 4 ? w[16] : 1;
  const grown =
    s *
    (1 + Math.exp(w[8]) * (11 - d) * Math.pow(s, -w[9]) * (Math.exp((1 - r) * w[10]) - 1) * easy);
  return clamp(grown, S_MIN, S_MAX);
}

/** Whole days until the next review, from a stability. */
export function intervalDays(stability: number): number {
  const modifier = (Math.pow(DESIRED_RETENTION, 1 / -DECAY) - 1) / FACTOR;
  return clamp(Math.round(stability * modifier), 1, MAX_INTERVAL_DAYS);
}

/**
 * A card's memory state. A card from before FSRS has none: its stability is
 * read as the interval the old ladder gave it (at 90% retention FSRS sets the
 * interval to the stability, so the old schedule is kept exactly), and its
 * difficulty as a first right answer's, one point harder per miss — ours, the
 * old card recorded nothing finer.
 */
export function stateOf(card: Card): { s: number; d: number } {
  if (card.s !== undefined && card.d !== undefined) return { s: card.s, d: card.d };
  return {
    s: clamp((card.due - card.seen) / DAY_MS, 1, S_MAX),
    d: clamp(initialDifficulty(3) + card.lapses, 1, 10),
  };
}

/**
 * Record one answer.
 *
 * A skip is not an answer about knowledge (the same rule as `observe`), and
 * leaves the card as it was. A right answer TYPED counts as FSRS's «easy»
 * when the caller says so: producing a word is the harder retrieval than
 * choosing it (Laufer and Goldstein 2004), so it stretches the next interval
 * further. A miss is «again», a right answer chosen «good».
 */
export function scheduleAnswer(
  memory: Memory,
  item: { id: string },
  outcome: "right" | "wrong" | "skipped",
  now: Date,
  { typed = false }: { typed?: boolean } = {},
): Memory {
  if (outcome === "skipped") return memory;
  const before = memory[item.id];
  const right = outcome === "right";
  const g: Rating = !right ? 1 : typed ? 4 : 3;
  const at = now.getTime();
  let s: number;
  let d: number;
  if (!before) {
    s = clamp(w[g - 1]!, S_MIN, S_MAX);
    d = initialDifficulty(g);
  } else {
    const state = stateOf(before);
    const r = retrievability((at - before.seen) / DAY_MS, state.s);
    s = nextStability(state.d, state.s, r, g);
    d = nextDifficulty(state.d, g);
  }
  const card: Card = {
    step: right ? (before ? Math.min(before.step + 1, MAX_STEP) : 0) : 0,
    due: at + intervalDays(s) * DAY_MS,
    seen: at,
    lapses: (before?.lapses ?? 0) + (!right && before ? 1 : 0),
    s: Math.round(s * 1000) / 1000,
    d: Math.round(d * 1000) / 1000,
    n: (before ? (before.n ?? 1) : 0) + 1,
  };
  return { ...memory, [item.id]: card };
}

/** 0 due, 1 new, 2 resting — lower is asked sooner. */
export type Urgency = 0 | 1 | 2;

export function urgency(memory: Memory, id: string, now: Date): Urgency {
  const card = memory[id];
  if (!card) return 1;
  return card.due <= now.getTime() ? 0 : 2;
}

/**
 * The order two items of the SAME urgency take: due and resting by due time
 * (most overdue, or soonest, first); new ones tie and fall through to the
 * caller's own order.
 */
export function dueOrder(memory: Memory, a: string, b: string): number {
  return (memory[a]?.due ?? 0) - (memory[b]?.due ?? 0);
}

/** How many of these items are due now — the whole pile. Without `ids`, every card. */
export function dueCount(memory: Memory, now: Date, ids?: Iterable<string>): number {
  const at = now.getTime();
  if (!ids) return Object.values(memory).filter((card) => card.due <= at).length;
  let n = 0;
  for (const id of ids) if ((memory[id]?.due ?? Infinity) <= at) n++;
  return n;
}

/** The start of the local day `now` is in, as the device running this sees it. */
function startOfDay(now: Date): number {
  const day = new Date(now.getTime());
  day.setHours(0, 0, 0, 0);
  return day.getTime();
}

/**
 * How many reviews were answered today: cards answered today that had been
 * answered before. A card from before FSRS (no `n`) counts as a review — the
 * first answer under FSRS would have written an `n`.
 */
export function reviewedToday(memory: Memory, now: Date): number {
  const from = startOfDay(now);
  const at = now.getTime();
  return Object.values(memory).filter(
    (card) => card.seen >= from && card.seen <= at && (card.n ?? 2) >= 2,
  ).length;
}

/**
 * What TODAY asks: the questions due, at most `REVIEWS_PER_DAY` less the
 * reviews already answered today. This is the number a learner is shown;
 * `dueCount` is the whole pile, and showing the pile made a debt that only
 * grew. What is over the cap waits for tomorrow, most overdue first
 * (`dueOrder`), and a sitting still offers it to whoever wants more.
 */
export function todayCount(memory: Memory, now: Date, ids?: Iterable<string>): number {
  return Math.min(
    dueCount(memory, now, ids),
    Math.max(0, REVIEWS_PER_DAY - reviewedToday(memory, now)),
  );
}

/**
 * The share of a sitting that may go to NEW questions, given how many are
 * due: `full` while the pile fits in a day's cap, then less, and none once it
 * is twice the cap. Every new question is a future review; pausing them while
 * the reviews catch up is what keeps the pile bounded (`schedule.test.ts`).
 */
export function newShareFor(pile: number, full: number): number {
  return full * clamp((2 * REVIEWS_PER_DAY - pile) / REVIEWS_PER_DAY, 0, 1);
}

/** How many come back within `days` from now, not counting those due already. */
export function comingBack(memory: Memory, now: Date, days = 1): number {
  const at = now.getTime();
  const horizon = at + days * DAY_MS;
  return Object.values(memory).filter((card) => card.due > at && card.due <= horizon).length;
}

/**
 * Several devices' memories as one: per question, the card answered most
 * recently. Each device only records what it observed, so the newest answer
 * is the truth about where that question stands.
 */
export function combineMemories(memories: readonly Memory[]): Memory {
  if (memories.length === 1) return memories[0]!;
  const out: Record<string, Card> = {};
  for (const memory of memories) {
    for (const [id, card] of Object.entries(memory)) {
      const current = out[id];
      if (!current || card.seen > current.seen) out[id] = card;
    }
  }
  return out;
}

const within = (x: unknown, lo: number, hi: number): x is number =>
  typeof x === "number" && Number.isFinite(x) && x >= lo && x <= hi;

/**
 * Read a stored memory back, keeping only well-formed cards.
 *
 * Null for something that is not a memory at all, so the sync endpoint can
 * refuse it; a record with some bad cards keeps the good ones. A card written
 * before FSRS has no `s`, `d` or `n` and is read as it was (`stateOf`).
 */
export function decodeMemory(raw: string): Memory | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
  const out: Record<string, Card> = {};
  let kept = 0;
  for (const [id, value] of Object.entries(parsed as Record<string, unknown>)) {
    if (kept >= MEMORY_LIMIT) break;
    if (!id.trim() || id.length > 200 || !value || typeof value !== "object") continue;
    const { step, due, seen, lapses, s, d, n } = value as Record<string, unknown>;
    if (
      ![step, due, seen, lapses].every((x) => typeof x === "number" && Number.isFinite(x) && x >= 0)
    )
      continue;
    out[id] = {
      step: Math.min(Math.trunc(step as number), MAX_STEP),
      due: Math.trunc(due as number),
      seen: Math.trunc(seen as number),
      lapses: Math.trunc(lapses as number),
      // The memory state travels whole: a stability without its difficulty is read like an old card.
      ...(within(s, S_MIN, S_MAX) && within(d, 1, 10) ? { s, d } : {}),
      ...(within(n, 1, 1_000_000) ? { n: Math.trunc(n) } : {}),
    };
    kept++;
  }
  return out;
}
