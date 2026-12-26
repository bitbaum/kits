/**
 * What a chat says while no word of the answer has arrived.
 *
 * Three dots and "Working on it" are true for the first seconds. After that
 * they read as a page that hung: a free model that is rationed, or a turn
 * that walks to its second or third model, takes 20 to 40 seconds, and a
 * person who is told nothing leaves or sends the question again. So the line
 * changes once, to say the wait is known and the answer is still coming.
 *
 * One sentence, in every product: nobody words this themselves. An app that
 * knows what the turn is doing says so with `LiveTurn.status`, and that
 * always wins over both lines here.
 */

/** After this long without a word, the waiting line changes. */
export const STILL_WORKING_AFTER_MS = 8_000;

export type WaitingLabels = {
  working: string;
  stillWorking: string;
};

export const DEFAULT_WAITING_LABELS: WaitingLabels = {
  working: "Working on it",
  stillWorking: "Still working. This answer is taking longer than usual.",
};

/**
 * The slow line for a product's labels. A product that translated `working`
 * and has no `stillWorking` yet keeps its own line: an English sentence in a
 * German chat is worse than a line that does not change.
 */
export function stillWorkingFor(labels: Partial<WaitingLabels>): string {
  if (labels.stillWorking?.trim()) return labels.stillWorking;
  const own = labels.working?.trim();
  return own && own !== DEFAULT_WAITING_LABELS.working ? own : DEFAULT_WAITING_LABELS.stillWorking;
}

/** Whether a turn that began `waitedMs` ago has been quiet long enough to say so. */
export const isSlowTurn = (waitedMs: number, afterMs = STILL_WORKING_AFTER_MS): boolean =>
  Number.isFinite(waitedMs) && waitedMs >= afterMs;

/** The line beside the dots: the app's own status, else ours by how long it has been. */
export function waitingLabel(
  waitedMs: number,
  labels: Partial<WaitingLabels> = {},
  status?: string | null,
  afterMs = STILL_WORKING_AFTER_MS,
): string {
  if (status?.trim()) return status;
  if (isSlowTurn(waitedMs, afterMs)) return stillWorkingFor(labels);
  return labels.working?.trim() ? labels.working : DEFAULT_WAITING_LABELS.working;
}
