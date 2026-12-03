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
export declare const NO_MEMORY: Memory;
/** The highest `step` a card counts to: kept only so cards written before FSRS still read. */
export declare const MAX_STEP = 5;
/**
 * The most cards a stored memory may hold. Every question in the packs is
 * about 1,800; this leaves room to grow and bounds what a hostile or broken
 * record can make a page parse.
 */
export declare const MEMORY_LIMIT = 10000;
/** Whether an item is scheduled here at all. */
/** FSRS-5 default weights (ts-fsrs 6.0.1, `FSRS5_DEFAULT_WEIGHTS`). */
export declare const FSRS_WEIGHTS: readonly [0.40255, 1.18385, 3.173, 15.69105, 7.1949, 0.5345, 1.4604, 0.0046, 1.54575, 0.1192, 1.01925, 1.9395, 0.11, 0.29605, 2.2698, 0.2315, 2.9898, 0.51655, 0.6621];
/**
 * The chance of recall the schedule aims at when a question comes back: 90%,
 * FSRS's own default. With FSRS-5's curve this makes the interval equal to
 * the stability, in days.
 */
export declare const DESIRED_RETENTION = 0.9;
/**
 * The longest a question waits: half a year. OURS, not a finding — a course
 * is not a lifetime deck, and a question that never comes back has quietly
 * left the course. FSRS itself allows a century.
 */
export declare const MAX_INTERVAL_DAYS = 180;
/**
 * How many reviews a day is told it has, at most: three sittings of eight.
 * OURS, not a finding: a ceiling, and most days are under it.
 */
export declare const REVIEWS_PER_DAY = 24;
/** FSRS ratings used here: a miss (Again), a right answer chosen (Good), typed (Easy). */
export type Rating = 1 | 3 | 4;
/** The chance of recalling a question `days` after it was last answered. */
export declare function retrievability(days: number, stability: number): number;
/** Whole days until the next review, from a stability. */
export declare function intervalDays(stability: number): number;
/**
 * A card's memory state. A card from before FSRS has none: its stability is
 * read as the interval the old ladder gave it (at 90% retention FSRS sets the
 * interval to the stability, so the old schedule is kept exactly), and its
 * difficulty as a first right answer's, one point harder per miss — ours, the
 * old card recorded nothing finer.
 */
export declare function stateOf(card: Card): {
    s: number;
    d: number;
};
/**
 * Record one answer.
 *
 * A skip is not an answer about knowledge (the same rule as `observe`), and
 * leaves the card as it was. A right answer TYPED counts as FSRS's «easy»
 * when the caller says so: producing a word is the harder retrieval than
 * choosing it (Laufer and Goldstein 2004), so it stretches the next interval
 * further. A miss is «again», a right answer chosen «good».
 */
export declare function scheduleAnswer(memory: Memory, item: {
    id: string;
}, outcome: "right" | "wrong" | "skipped", now: Date, { typed }?: {
    typed?: boolean;
}): Memory;
/** 0 due, 1 new, 2 resting — lower is asked sooner. */
export type Urgency = 0 | 1 | 2;
export declare function urgency(memory: Memory, id: string, now: Date): Urgency;
/**
 * The order two items of the SAME urgency take: due and resting by due time
 * (most overdue, or soonest, first); new ones tie and fall through to the
 * caller's own order.
 */
export declare function dueOrder(memory: Memory, a: string, b: string): number;
/** How many of these items are due now — the whole pile. Without `ids`, every card. */
export declare function dueCount(memory: Memory, now: Date, ids?: Iterable<string>): number;
/**
 * How many reviews were answered today: cards answered today that had been
 * answered before. A card from before FSRS (no `n`) counts as a review — the
 * first answer under FSRS would have written an `n`.
 */
export declare function reviewedToday(memory: Memory, now: Date): number;
/**
 * What TODAY asks: the questions due, at most `REVIEWS_PER_DAY` less the
 * reviews already answered today. This is the number a learner is shown;
 * `dueCount` is the whole pile, and showing the pile made a debt that only
 * grew. What is over the cap waits for tomorrow, most overdue first
 * (`dueOrder`), and a sitting still offers it to whoever wants more.
 */
export declare function todayCount(memory: Memory, now: Date, ids?: Iterable<string>): number;
/**
 * The share of a sitting that may go to NEW questions, given how many are
 * due: `full` while the pile fits in a day's cap, then less, and none once it
 * is twice the cap. Every new question is a future review; pausing them while
 * the reviews catch up is what keeps the pile bounded (`schedule.test.ts`).
 */
export declare function newShareFor(pile: number, full: number): number;
/** How many come back within `days` from now, not counting those due already. */
export declare function comingBack(memory: Memory, now: Date, days?: number): number;
/**
 * Several devices' memories as one: per question, the card answered most
 * recently. Each device only records what it observed, so the newest answer
 * is the truth about where that question stands.
 */
export declare function combineMemories(memories: readonly Memory[]): Memory;
/**
 * Read a stored memory back, keeping only well-formed cards.
 *
 * Null for something that is not a memory at all, so the sync endpoint can
 * refuse it; a record with some bad cards keeps the good ones. A card written
 * before FSRS has no `s`, `d` or `n` and is read as it was (`stateOf`).
 */
export declare function decodeMemory(raw: string): Memory | null;
